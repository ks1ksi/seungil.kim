import { Flights } from './flights.mjs'
import { Rooftops, STEP } from './run.mjs'
import { Cadence } from './cadence.mjs'
import { Scene } from './scene.mjs'
import { drawScarfButton } from './cheese.mjs'
import { starIcon } from './sprites.mjs'
import { label } from './lettering.mjs'
import { createSound } from './sound.mjs'

export function mount({ record, outfit, onBest, onOutfit }) {
  const root = document.getElementById('skyline-cat')
  const $ = (selector) => root.querySelector(selector)
  const links = [...root.querySelectorAll('nav a')]
  const stage = $('.rk-stage')
  const action = $('.rk-action')
  const cheese = $('.rk-cheese')
  const scarf = $('.rk-scarf')
  const outfitName = $('.rk-outfit')
  const home = $('.rk-home')
  const speaker = $('.rk-sound')
  const pause = $('.rk-pause')
  const speed = $('.rk-speed')
  const score = $('.rk-score b')
  const ko = /^ko/i.test(navigator.language)
  if (ko) {
    for (const selector of ['.rk-hint', '.rk-prize', '.rk-finish p']) $(selector).lang = 'ko'
    $('#rk-manual').lang = 'ko'
    $('#rk-manual').textContent =
      '화면을 누르거나 스페이스로 점프하고 공중에서 한 번 더 뛰어보세요. 별을 모으며 옥상을 달릴수록 빨라져요. 빨간 차단봉을 뛰어넘고 파란 발판으로 높이 뛰세요. 떨어지거나 부딪히면 게임이 끝나요. 화면을 누르거나 R로 재시작, C로 목도리 교체, P로 일시정지, Esc로 처음으로 돌아갈 수 있어요.'
  }
  const words = (kr, en) => (ko ? kr : en)
  const notice = $('[role=status]')
  if (ko) notice.lang = 'ko'
  const hint = $('.rk-hint')
  const prize = $('.rk-prize')
  const course = $('.rk-course')
  const menu = $('.rk-menu')
  const finish = $('.rk-finish')
  const scene = new Scene($('.rk-sky'))
  const sound = createSound()
  const reduced = window.matchMedia('(prefers-reduced-motion:reduce)')
  const run = new Rooftops(event)
  let motion = !reduced.matches
  let inView = true,
    visible = !document.hidden,
    frame = 0
  const frameClock = new Cadence()
  let clock = 0
  let best = 0,
    bestChanged = false,
    hintUntil = 0,
    outfitTimer
  let lostAt = -Infinity
  const valid = (n) => Number.isFinite(n) && n > 0
  const flights = new Flights(root, links, (i) => {
    if (motion) sound.effect('arrive', i + 1)
  })
  const active = () => run.status === 'running'
  const quiet = () => !inView || !visible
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
    scene.flower = value === 'flower'
    const name = scene.flower ? '노란 꽃무늬' : '빨간 체크'
    const next = scene.flower ? '빨간 체크' : '노란 꽃무늬'
    root.dataset.scarf = scene.flower ? 'flower' : 'plaid'
    scarf.setAttribute('aria-pressed', String(scene.flower))
    scarf.setAttribute('aria-label', next + ' 목도리로 바꾸기')
    outfitName.textContent = name + ' 목도리'
    drawScarfButton(scarf.querySelector('canvas').getContext('2d'), scene.flower)
    draw()
  }
  function changeOutfit() {
    scene.petAt = clock
    sound.effect('pet')
    setOutfit(scene.flower ? 'plaid' : 'flower')
    onOutfit(root.dataset.scarf)
    notice.textContent = words(
      '치즈가 ' + outfitName.textContent + '를 맸어요.',
      scene.flower ? 'Cheese is wearing a floral scarf.' : 'Cheese is wearing a plaid scarf.'
    )
    clearTimeout(outfitTimer)
    outfitName.hidden = false
    outfitTimer = setTimeout(() => {
      outfitName.hidden = true
      if (!motion || run.paused) {
        scene.petAt = -99
        draw()
      }
    }, 1550)
  }
  setOutfit(outfit)
  starIcon($('.rk-score canvas').getContext('2d'), 11, 11)

  let local
  const showTime = window.matchMedia('(min-width: 790px) and (min-height: 501px)')
  const time = $('time')
  function tickClock() {
    if (!showTime.matches || document.hidden) return
    local ??= new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Seoul',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
    const now = new Date()
    time.textContent = local.format(now)
    time.dateTime = now.toISOString()
  }
  tickClock()
  showTime.addEventListener?.('change', tickClock)
  setInterval(tickClock, 15000)

  // Measure in the first ResizeObserver delivery, after CSS layout and before
  // paint. Avoid a synchronous layout in the parser's startup task.
  let lastWidth = 0,
    lastHeight = 0,
    lastPageHeight = 0
  function resize() {
    const bounds = stage.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return
    const heightOfPage = root.clientHeight
    if (bounds.width === lastWidth && bounds.height === lastHeight && heightOfPage === lastPageHeight) return
    lastWidth = bounds.width
    lastHeight = bounds.height
    lastPageHeight = heightOfPage
    scene.resize(bounds.width, bounds.height)
    flights.resize(scene, bounds)
    const ratio = bounds.height / scene.h
    // Leave room for the 42-pixel sitting pose, the name and its pointer.
    const height = Math.round(44 * ratio + 31)
    cheese.style.left = (scene.anchor / scene.w) * 100 + '%'
    cheese.style.top = Math.round(scene.ground * ratio - height) + 'px'
    cheese.style.width = Math.round(Math.max(62, 52 * ratio)) + 'px'
    cheese.style.height = height + 'px'
    cheese.style.visibility = 'visible'
    draw()
    wake()
  }
  function writeHint(text, duration) {
    hint.querySelector('span').textContent = text
    hintUntil = clock + duration
    hint.hidden = !active() || run.paused
  }
  function applyPause() {
    const stop = run.paused || (!active() && !motion)
    pause.setAttribute('aria-pressed', String(stop))
    pause.setAttribute('aria-label', stop ? 'Resume' : active() ? 'Pause game' : 'Pause motion')
    sound.hold(quiet() || run.paused)
  }
  function panels() {
    const title = run.status === 'ready'
    const play = active() && !run.paused
    const over = run.status === 'over'
    root.dataset.mode = run.paused ? 'paused' : run.status
    course.hidden = !active()
    menu.hidden = play
    $('h1').hidden = !title
    $('.rk-job').hidden = !title
    finish.hidden = title || play
    cheese.hidden = !title
    prize.hidden = !play || run.magnet <= 0
    hint.hidden = !play || hintUntil <= clock
    score.textContent = run.score
    speed.textContent = run.pace.toFixed(2) + '×'
    action.setAttribute('aria-label', title ? 'Play' : over ? 'Retry' : run.paused ? 'Resume' : 'Jump')
    label($('.rk-face canvas'), title ? 'PLAY' : over ? 'RETRY' : 'RESUME', '#251839')
    if (run.paused || over) {
      label(finish.querySelector('canvas'), over ? 'GAME OVER' : 'PAUSE', '#ffefbf')
      finish.querySelector('p').textContent = '★ ' + run.score + '  ·  ' + words('최고 점수 ', 'BEST ') + best
    }
    applyPause()
  }
  function award(amount, point) {
    for (let i = 0; i < amount; i++) {
      const index = (run.score - amount + i) % links.length
      flights.start(index, clock + i * 0.105, scene, run, point, motion)
      if (index === links.length - 1 && motion) {
        scene.fx('lap', run, null, clock)
        sound.effect('lap')
      }
    }
    score.textContent = run.score
    if (run.score > best) {
      best = run.score
      bestChanged = true
    }
    notice.textContent = words(
      '별 ' + run.score + '개, 연속 ' + run.streak + '개.',
      run.score + ' stars. ' + run.streak + ' in a row.'
    )
  }
  function event(name, point) {
    if (motion) scene.fx(name, run, point, clock)
    sound.effect(name, run.score)
    if (name === 'start') {
      panels()
      writeHint(words('옥상 끝에서 탭 또는 스페이스로 점프', 'Tap or press Space near the edge'), 2.1)
      notice.textContent = words('출발! 별을 모아 보세요.', 'Go! Collect stars.')
    } else if (name === 'land') {
      if (point.wide)
        writeHint(words('긴 간격! 공중에서 한 번 더 점프', 'Wide gap! Jump again in midair'), 1.35)
      else if (point.pad) writeHint(words('파란 발판은 자동 점프', 'Blue spring · auto jump'), 1.14)
      else if (point.fork)
        writeHint(words('위로 가면 물고기, 아래로 가면 별', 'Fish above · stars below'), 1.35)
      else if (point.barrier && point.barrier > run.x)
        writeHint(words('빨간 차단봉을 뛰어넘기', 'Jump over the red barrier'), 1.17)
    } else if (name === 'collect') {
      award(1, point)
    } else if (name === 'treat') {
      notice.textContent = words('츄르 자석 발동!', 'Treat! Star magnet activated.')
    } else if (name === 'fish') {
      award(3, point)
      writeHint(words('황금 물고기 ★ +3', 'Golden fish ★ +3'), 1.2)
    } else if (name === 'fall') {
      lostAt = performance.now()
      saveBest()
      panels()
      notice.textContent = words(
        '게임 끝. 별 ' + run.score + '개. 탭해서 다시 시작!',
        'Game over. ' + run.score + ' stars. Tap to retry.'
      )
    }
  }
  function reset() {
    saveBest()
    run.reset()
    flights.clear()
    scene.bursts.length = 0
    scene.petAt = -99
    hintUntil = 0
    frameClock.reset()
    panels()
    notice.textContent = words('시작 준비 완료', 'Ready to play')
    draw()
    wake()
  }
  function togglePause() {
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
    if (document.hidden) return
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
    if (!active()) frameClock.resume()
    run.jump()
    wake()
  }
  function draw() {
    scene.paint(run, clock, !motion)
    flights.paint(clock)
    if (active()) {
      const pace = run.pace.toFixed(2) + '×'
      if (speed.textContent !== pace) speed.textContent = pace
      if (!hint.hidden && clock >= hintUntil) hint.hidden = true
      const boost = run.magnet > 0 && !run.paused
      if (prize.hidden === boost) prize.hidden = !boost
      if (boost) {
        const txt = words('♥ 츄르 자석 ', '♥ Star magnet ') + run.magnet.toFixed(1) + 's'
        if (prize.textContent !== txt) prize.textContent = txt
      }
    }
  }
  function animate(now) {
    frame = 0
    if (quiet() || run.paused || (!active() && !motion)) return frameClock.resume()
    if (!frameClock.update(now, active())) return wake()
    clock += frameClock.elapsed
    for (let i = 0; i < frameClock.steps && active(); i++) run.step(STEP)
    draw()
    wake()
  }
  function wake() {
    if (!frame && !quiet() && !run.paused && (active() || motion)) frame = requestAnimationFrame(animate)
  }
  function visibility() {
    frameClock.resume()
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
    if (e.button === 0 && e.isPrimary && active() && !run.paused) {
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
  home.addEventListener('click', reset)
  cheese.addEventListener('click', changeOutfit)
  scarf.addEventListener('click', changeOutfit)
  speaker.addEventListener('click', () => speaker.setAttribute('aria-pressed', String(sound.toggle())))
  // A mouse click on a setting must not consume the next spacebar jump.
  // Deliberate keyboard focus still activates each native button normally.
  for (const button of [cheese, speaker, scarf, pause, home]) {
    button.addEventListener('click', (e) => {
      if (e.detail > 0 && document.activeElement === button) action.focus({ preventScroll: true })
    })
  }
  for (const a of links)
    a.addEventListener('click', () => {
      if (active() && !run.paused) togglePause()
    })
  document.addEventListener('keydown', (ev) => {
    if (ev.altKey || ev.metaKey || ev.ctrlKey || ev.isComposing || quiet()) return
    const keys = ['Space', 'ArrowUp', 'KeyW', 'KeyP', 'Escape', 'KeyR', 'KeyC']
    if (!keys.includes(ev.code)) return
    if (ev.code === 'Space' && ev.target !== document.body && ev.target !== action) return
    ev.preventDefault()
    if (ev.repeat) return
    if (ev.code === 'Escape') return reset()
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
    tickClock()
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
    applyPause()
    draw()
    wake()
  })
  panels()
  if (!window.ResizeObserver) resize()
  return { setBest, setOutfit }
}
