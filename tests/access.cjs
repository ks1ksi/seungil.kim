const { chromium, webkit, firefox } = require('playwright-core'),
  assert = require('node:assert/strict')
const serve = require('./serve.cjs')
let site, url
const opened = (page) => page.locator('.home').waitFor({ state: 'hidden' })
async function inspect(engine) {
  const b = await engine.launch(engine === chromium ? { executablePath: engine.executablePath() } : {})
  try {
    const page = await b.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      reducedMotion: 'reduce',
      locale: 'ko-KR',
    })
    const faults = []
    page.setDefaultTimeout(3200)
    page.on('pageerror', (err) => faults.push(err.message))
    await page.clock.install({ time: new Date('2026-12-19T16:00:00Z') })
    await page.clock.pauseAt(new Date('2026-12-19T16:00:01Z'))
    await page.goto(url)
    await opened(page)
    const el = (q) => page.locator(q)
    const mode = () => el('#skyline-cat').getAttribute('data-mode')
    await page.clock.runFor(160)
    await el('.rk-cheese').waitFor({ state: 'visible' })
    assert.equal(await el('.rk-name').evaluate((e) => e.getBoundingClientRect().width > 300 && document.fonts.check('20px Letters')), true)
    assert.ok(await el('.rk-sky').evaluate((canvas) => canvas.width === 390 && canvas.height > 600))
    assert.equal(await el('.rk-pause').getAttribute('aria-pressed'), 'true')
    await page.keyboard.press('Space')
    await page.clock.runFor(505)
    assert.equal(await mode(), 'running')
    assert.equal(await el('.rk-lights [data-lit]').count(), 1)
    assert.equal(await el('.rk-lights [data-catch]').count(), 0)
    await page.setViewportSize({ width: 844, height: 390 })
    await page.clock.runFor(300)
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
    await page.clock.runFor(5000)
    assert.equal(await mode(), 'paused')
    await page.evaluate(() => window.dispatchEvent(new Event('pageshow')))
    await page.clock.runFor(400)
    assert.equal(await mode(), 'paused')
    await page.keyboard.press('p')
    await page.clock.runFor(2600)
    assert.equal(await mode(), 'over')
    await page.keyboard.press('r')
    assert.equal(await mode(), 'running')
    await page.keyboard.press('Escape')
    assert.equal(await mode(), 'ready')
    await page.setViewportSize({ width: 1200, height: 820 })
    await page.waitForFunction(() => document.querySelector('time').textContent === '01:00', null, {
      polling: 50,
    })
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.clock.runFor(150)
    await page.keyboard.press('Space')
    await page.clock.runFor(406)
    await page.setViewportSize({ width: 360, height: 700 })
    await page.clock.runFor(920)
    assert.equal(await el('.rk-lights [data-lit]').count(), 1)
    assert.equal(await el('.rk-lights [data-catch]').count(), 0)
    await page.clock.runFor(3900)
    assert.equal(await mode(), 'over')
    await page.evaluate(() => document.querySelector('.rk-action').click())
    await page.clock.runFor(95)
    assert.equal(await mode(), 'running')
    assert.deepEqual(faults, [])
    await page.close()
    const nj = await b.newPage({ javaScriptEnabled: false, viewport: { width: 360, height: 680 } })
    await nj.goto(site)
    assert.equal(await nj.locator('nav a:visible').count(), 6)
    assert.equal(await nj.locator('h1').isVisible(), true)
    assert.equal(await nj.locator('button:visible').count(), 0)
    console.log(engine.name(), 'reduced motion, resize, tab pause, loss, R, no-JS links passed')
  } finally {
    await b.close()
  }
}
async function inputs(engine) {
  const b = await engine.launch(engine === chromium ? { executablePath: engine.executablePath() } : {})
  try {
    const page = await b.newPage({ viewport: { width: 1180, height: 800 }, reducedMotion: 'no-preference' })
    page.setDefaultTimeout(3200)
    await page.clock.install({ time: new Date('2026-12-19T16:00:00Z') })
    await page.clock.pauseAt(new Date('2026-12-19T16:00:01Z'))
    await page.goto(url)
    await opened(page)
    await page.clock.runFor(160)
    const el = (q) => page.locator(q)
    const mode = () => el('#skyline-cat').getAttribute('data-mode')

    // The second finger lands while the first is still down.
    await el('.rk-action').click()
    const handled = await el('.rk-action').evaluate((action) =>
      [true, false].map((isPrimary, i) => {
        const e = new PointerEvent('pointerdown', {
          pointerId: i + 1,
          pointerType: 'touch',
          isPrimary,
          button: 0,
          bubbles: true,
          cancelable: true,
        })
        action.dispatchEvent(e)
        return e.defaultPrevented
      })
    )
    assert.deepEqual(handled, [true, true])

    // A setting clicked with the mouse leaves Space to the jump.
    await el('.rk-sound').click()
    assert.equal(await el('.rk-sound').getAttribute('aria-pressed'), 'false')
    await page.keyboard.press('p')
    assert.equal(await mode(), 'paused')
    await page.keyboard.press('Space')
    assert.equal(await mode(), 'running')
    assert.equal(await el('.rk-sound').getAttribute('aria-pressed'), 'false')

    // Holding Enter is a single press.
    await page.keyboard.press('Escape')
    await el('.rk-action').evaluate((action) => {
      window.clicks = 0
      action.addEventListener('click', () => window.clicks++)
      action.focus()
    })
    for (let i = 0; i < 5; i++) await page.keyboard.down('Enter')
    await page.keyboard.up('Enter')
    assert.equal(await page.evaluate(() => window.clicks), 1)

    // Pausing a finished run leaves the background motion setting alone.
    await page.clock.runFor(5000)
    assert.equal(await mode(), 'over')
    assert.equal(await el('.rk-pause').getAttribute('aria-disabled'), 'true')
    await page.keyboard.press('p')
    await el('.rk-pause').evaluate((button) => button.click())
    await page.keyboard.press('Escape')
    assert.equal(await el('.rk-pause').getAttribute('aria-pressed'), 'false')
    assert.equal(await el('.rk-pause').getAttribute('aria-disabled'), 'false')
    await page.keyboard.press('p')
    assert.equal(await el('.rk-pause').getAttribute('aria-pressed'), 'true')

    // A newcomer sees the controls until the first double jump, then never again.
    const guest = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })).newPage()
    await guest.clock.install({ time: new Date('2026-12-19T16:00:00Z') })
    await guest.clock.pauseAt(new Date('2026-12-19T16:00:01Z'))
    await guest.goto(url)
    await opened(guest)
    await guest.clock.runFor(160)
    const tip = guest.locator('.rk-tip')
    assert.equal(await tip.isVisible(), false)
    await guest.keyboard.press('Space')
    assert.equal(await tip.isVisible(), true)
    await guest.clock.runFor(4000)
    assert.equal(await guest.locator('#skyline-cat').getAttribute('data-mode'), 'over')
    assert.equal(await tip.isVisible(), false)
    assert.equal(await guest.locator('.rk-finish [data-record]').count(), 0)
    await guest.keyboard.press('r')
    assert.equal(await tip.isVisible(), true)
    await guest.clock.runFor(100)
    await guest.keyboard.press('Space')
    assert.equal(await tip.isVisible(), false)
    await guest.reload()
    await opened(guest)
    await guest.clock.runFor(160)
    await guest.keyboard.press('Space')
    assert.equal(await tip.isVisible(), false)
    await guest.context().close()

    // One drawn pixel per device pixel, up to the limit that keeps phones cool.
    for (const [width, height, deviceScaleFactor, expected] of [
      [390, 844, 2, 780],
      [390, 844, 3, 975],
      [272, 844, 2, 544],
      [1440, 900, 2, 1960],
    ]) {
      const screen = await b.newPage({ viewport: { width, height }, deviceScaleFactor })
      await screen.addInitScript(() => {
        // The first layer fills the whole stage. An extra column from
        // rounding would make the browser scale the sky every frame.
        const draw = CanvasRenderingContext2D.prototype.drawImage
        CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
          if (this.canvas.classList.contains('rk-sky')) {
            window.skyPixels = [image.width, image.height]
            CanvasRenderingContext2D.prototype.drawImage = draw
          }
          return draw.call(this, image, ...args)
        }
      })
      await screen.goto(url)
      await opened(screen)
      await screen.locator('.rk-cheese').waitFor({ state: 'visible' })
      const pixels = await screen.locator('.rk-sky').evaluate((canvas) => [canvas.width, canvas.height])
      assert.equal(pixels[0], expected)
      assert.deepEqual(await screen.evaluate(() => window.skyPixels), pixels)
      await screen.close()
    }
    console.log(engine.name(), 'newcomer tip, sharp canvas, second finger, settings, held Enter and pause after a loss passed')
  } finally {
    await b.close()
  }
}
;(async () => {
  const server = process.argv[2] ? null : await serve()
  try {
    site = process.argv[2] || server.url
    url = site + '#cheese'
    for (const engine of [chromium, webkit, firefox]) {
      await inspect(engine)
      await inputs(engine)
    }
  } finally {
    server?.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
