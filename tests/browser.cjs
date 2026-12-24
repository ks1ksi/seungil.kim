const serve = require('./serve.cjs')
const assert = require('node:assert/strict')
const pw = require('playwright-core')
// The game sits behind the cat. #cheese opens it directly.
let url, server
const seed = 75641872

// Use only public controls, with an identical random seed in all engines.
async function course(engine, phone, jumps) {
  const browser = await pw[engine].launch(
    engine === 'chromium' ? { executablePath: pw[engine].executablePath() } : {}
  )
  try {
    const page = await browser.newPage({
      viewport: phone ? { width: 390, height: 844 } : { width: 1180, height: 800 },
      locale: 'ko-KR',
      hasTouch: phone,
      isMobile: phone && engine !== 'firefox',
    })
    const issues = []
    page.on('pageerror', (e) => issues.push(e.message))
    const origin = new URL(url).origin
    page.on('request', (r) => {
      if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== origin) issues.push(r.url())
    })
    await page.addInitScript((n) => {
      Math.random = () => n / 4294967296
      localStorage['seoul-rooftops-best-score-v3'] ??= '5'
    }, seed)
    await page.clock.install({ time: new Date('2026-12-19T13:07:10Z') })
    await page.clock.pauseAt(new Date('2026-12-19T13:07:11Z'))
    await page.goto(url)
    await page.locator('.home').waitFor({ state: 'hidden' })
    await page.clock.runFor(180)
    const el = (s) => page.locator(s)
    await el('.rk-cheese').waitFor({ state: 'visible' })
    const mode = () => el('#skyline-cat').getAttribute('data-mode')
    const score = async () => Number(await el('.rk-score b').innerText())
    const touch = async (selector) => {
      const b = await el(selector).boundingBox()
      const input = phone ? page.touchscreen.tap.bind(page.touchscreen) : page.mouse.click.bind(page.mouse)
      await input(b.x + b.width / 2, b.y + b.height / 2)
    }
    const jump = () => (phone ? touch('.rk-action') : page.keyboard.press('Space'))
    assert.equal(await mode(), 'ready')
    assert.equal(await el('#skyline-cat a').count(), 0)
    await touch('.rk-cheese')
    assert.equal(await el('#skyline-cat').getAttribute('data-scarf'), 'flower')
    await page.keyboard.press('c')
    assert.equal(await el('#skyline-cat').getAttribute('data-scarf'), 'plaid')
    await touch('.rk-scarf')
    assert.equal(await el('#skyline-cat').getAttribute('data-scarf'), 'flower')
    assert.equal(await page.evaluate(() => localStorage['seoul-rooftops-cheese-scarf-v1']), 'flower')
    // Sound is on from the start, and can be turned off.
    const loud = () => el('.rk-sound').getAttribute('aria-pressed')
    assert.equal(await loud(), 'true')
    await touch('.rk-sound')
    assert.equal(await loud(), 'false')
    await touch('.rk-sound')
    assert.equal(await loud(), 'true')
    await touch('.rk-action')
    assert.equal(await mode(), 'running')
    let ms = 0
    async function advance(t) {
      const end = Math.round(t * 1000)
      assert.ok(end >= ms)
      await page.clock.runFor(end - ms)
      ms = end
    }
    await advance(0.41)
    assert.equal(await score(), 1)
    assert.equal(await el('.rk-lights [data-lit]').count(), 0)
    await touch('.rk-pause')
    assert.equal(await mode(), 'paused')
    const speed = await el('.rk-speed').innerText()
    await page.clock.runFor(900)
    assert.equal(await el('.rk-speed').innerText(), speed)
    assert.equal(await el('.rk-lights [data-lit]').count(), 0)
    await touch('.rk-action')
    // Check the burst itself. The DOM light can turn on even if the actual
    // star flew to (0, 0) because its target was measured while hidden.
    await advance(0.66)
    const impact = await el('.rk-flights').evaluate((canvas) => {
      const box = canvas.getBoundingClientRect()
      const slot = document.querySelector('.rk-lights canvas').getBoundingClientRect()
      const { width, height } = canvas
      const { data } = canvas.getContext('2d').getImageData(0, 0, width, height)
      let x = 0, y = 0, n = 0
      for (let i = 0; i < width * height; i++) {
        if (!data[4 * i + 3]) continue
        x += i % width
        y += Math.floor(i / width)
        n++
      }
      return Math.hypot(box.left + (x / n) * box.width / width - slot.left - slot.width / 2,
        box.top + (y / n) * box.height / height - slot.top - slot.height / 2)
    })
    assert.ok(impact < 10, 'first burst lands on the moving gauge slot, distance ' + impact)
    await advance(0.97)
    assert.equal(await el('.rk-lights [data-lit]').count(), 1)
    assert.equal(await el('.rk-prize, .rk-hint, .rk-outfit').count(), 0)
    // A returning player already knows the controls.
    assert.equal(await el('.rk-tip').isVisible(), false)
    const milestones = [
      [5.5, 11, 6, false],
      [7.38, 14, 8, false],
      [9.4, 25, 9, true],
      [12.68, 43, 1, true],
      [13.6, 45, 1, false],
    ]
    for (const t of jumps.slice(1)) {
      while (milestones.length && milestones[0][0] <= t) {
        const [time, total, lights, bonus] = milestones.shift()
        if (time === 9.4) {
          // The last star arrives and its light expires in the same frame.
          await advance(9.23)
          await page.clock.fastForward(80)
          ms += 80
        }
        await advance(time)
        assert.equal(await score(), total, 'score at ' + time)
        assert.equal(await el('.rk-lights [data-lit]').count(), lights, 'lights at ' + time)
        assert.equal(await el('.rk-course[data-double]').count(), Number(bonus))
      }
      await advance(t)
      assert.equal(await mode(), 'running', 'unexpected game over at ' + t)
      await jump()
    }
    await advance(31.6)
    assert.equal(milestones.length, 0)
    assert.equal(await score(), 140)
    assert.equal(await el('.rk-lights [data-lit]').count(), 1)
    assert.ok(parseFloat(await el('.rk-speed').innerText()) > 2)
    await advance(36)
    assert.equal(await mode(), 'over')
    const final = await score()
    await page.clock.runFor(4000)
    assert.equal(await mode(), 'over')
    assert.equal(await score(), final)
    assert.equal(await el('.rk-action').getAttribute('aria-label'), 'Retry')
    assert.match(await el('.rk-finish p').innerText(), new RegExp('\\b' + final + '\\b.*COMBO$'))
    assert.equal(await el('.rk-finish [data-record]').count(), 1)
    await jump()
    assert.equal(await mode(), 'running')
    assert.equal(await score(), 0)
    await page.clock.runFor(3000)
    assert.equal(await mode(), 'over')
    assert.equal(await el('.rk-finish [data-record]').count(), 0)
    await page.reload()
    await page.locator('.home').waitFor({ state: 'hidden' })
    await page.clock.runFor(160)
    assert.equal(await el('#skyline-cat').getAttribute('data-scarf'), 'flower')
    await touch('.rk-action')
    await page.clock.runFor(3000)
    assert.equal(await mode(), 'over')
    assert.match(await el('.rk-finish p').innerText(), new RegExp('\\b' + final + '$'))
    await page.keyboard.press('Escape')
    assert.equal(await mode(), 'ready')
    assert.equal(await el('.rk-lights [data-lit]').count(), 0)
    // Pause decorative effects during takeoff, then restore them after
    // the dust has expired. Expired particles must never stop the run.
    await jump()
    await page.clock.runFor(135)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.clock.runFor(820)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.clock.runFor(2300)
    assert.equal(await mode(), 'over', 'physics is still running after a motion preference change')
    assert.deepEqual(issues, [])
    console.log(engine, phone ? 'touch' : 'keyboard', 'passed')
  } finally {
    await browser.close()
  }
}
;(async () => {
  const { Rooftops, STEP } = await import('../src/run.mjs')
  const { drive } = await import('./driver.mjs')
  const jumps = []
  const game = new Rooftops((name) => {
    if (name === 'jump' || name === 'double') jumps.push(game.time)
  }, seed)
  while (game.time < 31.67 && game.status !== 'over') {
    // Starting and resuming each wait up to two frames, so the page jumps up to
    // 0.07 s earlier than this. Aim at the edge to stay inside PERFECT.
    drive(game, { lead: 0 })
    game.step(STEP)
  }
  assert.equal(game.status, 'running')
  server = await serve()
  url = (process.argv[2] || server.url) + '#cheese'
  for (const engine of ['chromium', 'webkit', 'firefox']) {
    await course(engine, false, jumps)
    await course(engine, true, jumps)
  }
})()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => server?.close())
