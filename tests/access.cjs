const { chromium, webkit, firefox } = require('playwright-core'),
  assert = require('node:assert/strict')
const url = process.argv[2] || require('node:url').pathToFileURL(process.cwd() + '/dist/index.html').href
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
    const el = (q) => page.locator(q)
    const mode = () => el('main').getAttribute('data-mode')
    await page.clock.runFor(160)
    await el('.rk-cheese').waitFor({ state: 'visible' })
    assert.equal(await el('.rk-name').evaluate((img) => img.complete && img.naturalWidth === 168), true)
    assert.ok(await el('.rk-sky').evaluate((canvas) => canvas.width === 472 && canvas.height > 600))
    assert.equal(await el('.rk-pause').getAttribute('aria-pressed'), 'true')
    await page.keyboard.press('Space')
    await page.clock.runFor(505)
    assert.equal(await mode(), 'running')
    assert.equal(await el('nav [data-lit]').count(), 1)
    assert.equal(await el('nav [data-catch]').count(), 0)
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
    assert.equal(await el('nav a[data-lit]').count(), 1)
    assert.equal(await el('nav a[data-catch]').count(), 0)
    await page.clock.runFor(3900)
    assert.equal(await mode(), 'over')
    await page.evaluate(() => document.querySelector('.rk-action').click())
    await page.clock.runFor(95)
    assert.equal(await mode(), 'running')
    assert.deepEqual(faults, [])
    await page.close()
    const nj = await b.newPage({ javaScriptEnabled: false, viewport: { width: 360, height: 680 } })
    await nj.goto(url)
    assert.equal(await nj.locator('nav a:visible').count(), 6)
    assert.equal(await nj.locator('h1 span').isVisible(), true)
    assert.equal(await nj.locator('button:visible').count(), 0)
    console.log(engine.name(), 'reduced motion, resize, tab pause, loss, R, no-JS links passed')
  } finally {
    await b.close()
  }
}
;(async () => {
  for (const engine of [chromium, webkit, firefox]) await inspect(engine)
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
