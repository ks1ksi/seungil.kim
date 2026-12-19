const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')
const pw = require('playwright-core')
const url = pathToFileURL(process.cwd() + '/dist/index.html').href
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
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) issues.push(r.url())
    })
    await page.addInitScript((n) => {
      Math.random = () => n / 4294967296
    }, seed)
    await page.clock.install({ time: new Date('2026-12-19T13:07:10Z') })
    await page.clock.pauseAt(new Date('2026-12-19T13:07:11Z'))
    await page.goto(url)
    await page.clock.runFor(180)
    const el = (s) => page.locator(s)
    const mode = () => el('main').getAttribute('data-mode')
    const score = async () => Number(await el('.rk-score b').innerText())
    const touch = async (selector) => {
      const b = await el(selector).boundingBox()
      const input = phone ? page.touchscreen.tap.bind(page.touchscreen) : page.mouse.click.bind(page.mouse)
      await input(b.x + b.width / 2, b.y + b.height / 2)
    }
    const jump = () => (phone ? touch('.rk-action') : page.keyboard.press('Space'))
    assert.equal(await mode(), 'ready')
    assert.equal(await el('nav a[href]').count(), 6)
    await touch('.rk-cheese')
    assert.equal(await el('main').getAttribute('data-scarf'), 'flower')
    await page.keyboard.press('c')
    assert.equal(await el('main').getAttribute('data-scarf'), 'plaid')
    await touch('.rk-scarf')
    await touch('.rk-sound')
    assert.equal(await el('.rk-sound').getAttribute('aria-pressed'), 'true')
    await touch('.rk-sound')
    await touch('.rk-action')
    assert.equal(await mode(), 'running')
    let ms = 0
    async function advance(t) {
      const end = Math.round(t * 1000)
      assert.ok(end >= ms)
      await page.clock.runFor(end - ms)
      ms = end
    }
    await advance(0.5)
    assert.equal(await score(), 1)
    assert.equal(await el('a[data-lit]').count(), 0)
    await touch('.rk-pause')
    assert.equal(await mode(), 'paused')
    const speed = await el('.rk-speed').innerText()
    await page.clock.runFor(900)
    assert.equal(await el('.rk-speed').innerText(), speed)
    assert.equal(await el('a[data-lit]').count(), 0)
    await touch('.rk-action')
    await advance(1.19)
    assert.equal(await el('a[data-lit]').count(), 1)
    for (const t of jumps.slice(1)) {
      await advance(t)
      assert.equal(await mode(), 'running', 'unexpected game over at ' + t)
      if (t > 4 && t < 7) assert.ok(await el('.rk-prize').isVisible())
      await jump()
    }
    await advance(32)
    assert.equal(await score(), 51)
    assert.equal(await el('nav a[data-lit]').count(), 6)
    assert.ok(parseFloat(await el('.rk-speed').innerText()) > 1.74)
    await advance(36)
    assert.equal(await mode(), 'over')
    const final = await score()
    await page.clock.runFor(4000)
    assert.equal(await mode(), 'over')
    assert.equal(await score(), final)
    assert.equal(await el('.rk-action').getAttribute('aria-label'), 'Retry')
    assert.ok((await el('.rk-finish p').innerText()).endsWith(String(final)))
    await jump()
    assert.equal(await mode(), 'running')
    assert.equal(await score(), 0)
    await page.clock.runFor(3000)
    assert.equal(await mode(), 'over')
    await page.reload()
    await page.clock.runFor(160)
    assert.equal(await el('main').getAttribute('data-scarf'), 'flower')
    await touch('.rk-action')
    await page.clock.runFor(3000)
    assert.equal(await mode(), 'over')
    assert.ok((await el('.rk-finish p').innerText()).endsWith(String(final)))
    await page.keyboard.press('Escape')
    assert.equal(await mode(), 'ready')
    assert.equal(await el('a[data-lit]').count(), 0)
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
    drive(game)
    game.step(STEP)
  }
  assert.equal(game.status, 'running')
  for (const engine of ['chromium', 'webkit', 'firefox']) {
    await course(engine, false, jumps)
    await course(engine, true, jumps)
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
