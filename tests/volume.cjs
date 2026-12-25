// Exercise the shipped controls against real audio clocks. Record only the
// nodes that connect directly to the speakers, to catch any bypassed fader.
const assert = require('node:assert/strict')
const { chromium, firefox, webkit } = require('playwright-core')
const serve = require('./serve.cjs')

function observe() {
  window.outputs = []
  window.starts = []
  const connect = AudioNode.prototype.connect
  AudioNode.prototype.connect = function (target, ...args) {
    if (target === this.context.destination) window.outputs.push(this)
    return connect.call(this, target, ...args)
  }
  const start = AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start = function (...args) {
    window.starts.push(this.buffer.duration)
    return start.apply(this, args)
  }
}

async function check(engine, url) {
  const browser = await engine.launch(engine === chromium ? { executablePath: chromium.executablePath() } : {})
  const mobile = engine !== firefox
  const errors = []
  try {
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
      locale: mobile ? 'ko-KR' : 'en-US',
      isMobile: mobile,
      hasTouch: mobile,
      reducedMotion: 'reduce',
    })
    page.setDefaultTimeout(12000)
    let catRequests = 0
    page.on('request', (r) => {
      if (new URL(r.url()).pathname.endsWith('/cheese-meow.mp3')) catRequests++
    })
    page.on('pageerror', (e) => errors.push(e.message))
    await page.addInitScript(observe)
    const el = (selector) => page.locator(selector)
    const press = (selector) => (mobile ? el(selector).tap() : el(selector).click())
    const output = (index, value) =>
      page.waitForFunction(
        ([index, value]) => {
          const node = outputs[index]
          return (
            node instanceof GainNode &&
            node.context.state === 'running' &&
            Math.abs(node.gain.value - value / 100) < 0.002
          )
        },
        [index, value],
        { polling: 25 },
      )
    const suspended = (index) => page.waitForFunction((i) => outputs[i]?.context.state === 'suspended', index)
    const quiet = async () => {
      assert.deepEqual(await page.evaluate(() => [outputs.length, starts.length]), [0, 0])
    }
    const mode = () => el('#skyline-cat').getAttribute('data-mode')
    const home = el('#volume-home input')
    const game = el('#volume-game input')
    const level = async (field, n) => {
      assert.equal(await field.inputValue(), String(n))
      assert.equal(await field.getAttribute('aria-valuetext'), n + '%')
      assert.equal(await field.evaluate((e) => e.nextElementSibling.textContent), n + '%')
    }
    const store = () =>
      page.evaluate(() => [localStorage.getItem('cheese-volume-v1'), localStorage.getItem('cheese-sound-v1')])

    await page.goto(url)
    const hint = el('.home .volume-hint')
    await hint.waitFor()
    await quiet()
    assert.equal(await hint.textContent(), mobile ? '소리가 나요' : 'Sound on')
    await press('.home .volume-hint')
    await quiet()
    await level(home, 100)
    const rect = await home.boundingBox()
    if (mobile) await page.touchscreen.tap(rect.x + rect.width * 0.4, rect.y + rect.height / 2)
    else await page.mouse.click(rect.x + rect.width * 0.4, rect.y + rect.height / 2)
    const tapped = Number(await home.inputValue())
    assert.ok(tapped >= 20 && tapped <= 60, 'native slider accepts a pointer')
    await home.fill('34')
    await level(home, 34)
    await output(0, 34)
    assert.deepEqual(await store(), ['34', 'on'])
    assert.equal(await page.evaluate(() => starts.length), 0, 'adjusting volume does not feed the cat')
    await home.press('Escape')
    assert.ok(await home.isHidden())

    await press('.cat button')
    await el('.rk-hud .volume-hint').waitFor()
    assert.equal(await el('.rk-hud .volume-hint').textContent(), mobile ? '음악이 나와요' : 'Music on')
    await press('.rk-hud .volume-hint')
    await level(game, 34)
    await output(1, 34)
    await page.waitForFunction(() => starts.some((duration) => duration > 90))
    assert.equal(catRequests, 1, 'home and game share the same recording')
    await game.press('ArrowUp')
    await level(game, 35)
    await output(1, 35)
    await game.press('Home')
    await level(game, 0)
    await suspended(1)
    assert.equal(await el('.rk-sound').getAttribute('aria-pressed'), 'false')
    assert.deepEqual(await store(), ['35', 'off'])
    await press('.rk-sound')
    await output(1, 35)
    await level(game, 35)
    await game.press('End')
    await level(game, 100)
    await game.press('ArrowLeft')
    await level(game, 99)
    // Stepping down to zero restores the level where the descent began.
    await game.fill('5')
    await page.waitForTimeout(1600)
    for (let i = 0; i < 5; i++) await game.press('ArrowLeft')
    await level(game, 0)
    assert.deepEqual(await store(), ['5', 'off'])
    await press('.rk-sound')
    await level(game, 5)
    if (mobile) {
      await page.setViewportSize({ width: 375, height: 320 })
      await page.waitForFunction(
        () => document.querySelector('#volume-game input').getAttribute('aria-orientation') === 'vertical',
      )
      const slider = await game.boundingBox()
      const title = await el('#skyline-cat h1').boundingBox()
      assert.ok(slider.height > slider.width && slider.x > title.x + title.width, 'slider leaves the title clear')
      await page.touchscreen.tap(slider.x + slider.width / 2, slider.y + slider.height * 0.75)
      const low = Number(await game.inputValue())
      await page.touchscreen.tap(slider.x + slider.width / 2, slider.y + slider.height * 0.25)
      const high = Number(await game.inputValue())
      assert.ok(low < 40 && high > 60, 'volume increases towards the top')
      await page.setViewportSize({ width: 390, height: 844 })
      await page.waitForFunction(
        () => document.querySelector('#volume-game input').getAttribute('aria-orientation') === 'horizontal',
      )
    }
    await game.fill('27')
    await game.press('Escape')
    assert.equal(await mode(), 'ready')
    assert.ok(await game.isHidden())
    await output(1, 27)

    // Two clicks faster than the fade should not leave a stale suspend.
    await el('.rk-sound').evaluate((b) => {
      b.click()
      b.click()
    })
    await page.waitForTimeout(150)
    await output(1, 27)
    await press('.rk-action')
    await press('.rk-pause')
    assert.equal(await mode(), 'paused')
    await suspended(1)
    await press('.rk-pause')
    await output(1, 27)
    await press('.rk-home')
    await el('.night').waitFor({ state: 'hidden' })
    await suspended(1)
    await level(home, 27)
    assert.equal(await page.evaluate(() => outputs.length), 2, 'one fader per AudioContext')
    assert.ok(await hint.isHidden())
    await page.reload()
    await el('.home .sound').waitFor()
    await quiet()
    await level(home, 27)
    assert.ok(await hint.isHidden(), 'one hint per tab')
    await press('.home .sound')
    assert.deepEqual(await store(), ['27', 'off'])
    await page.goto(url + '#cheese')
    await el('.rk-sound').waitFor()
    await level(game, 0)
    assert.equal(await el('.rk-sound').getAttribute('aria-pressed'), 'false')
    await press('.rk-action')
    await page.waitForTimeout(180)
    await quiet()
    await page.reload()
    await el('.rk-sound').waitFor()
    await quiet()
    await press('.rk-sound')
    await output(0, 27)
    await page.waitForFunction(() => starts.some((duration) => duration > 90))
    await page.close()

    const fresh = await browser.newPage({ reducedMotion: 'reduce' })
    await fresh.addInitScript(observe)
    fresh.on('pageerror', (e) => errors.push(e.message))
    await fresh.goto(url + '#cheese')
    await fresh.locator('.rk-hud .volume-hint').waitFor()
    await fresh.keyboard.press('Tab')
    await fresh.keyboard.press('Shift+Tab')
    assert.deepEqual(
      await fresh.evaluate(() => [outputs.length, starts.length]),
      [0, 0],
      'no autoplay on direct visit or Tab',
    )
    await fresh.locator('.rk-action').press('Space')
    await fresh.waitForFunction(() => starts.some((duration) => duration > 90))
    // Neither a drag nor a focused slider may swallow the next jump.
    const slider = fresh.locator('#volume-game input')
    const focused = () => fresh.evaluate(() => document.activeElement.className)
    for (const key of ['Space', 'ArrowUp']) {
      await fresh.goto('about:blank')
      await fresh.goto(url + '#cheese')
      await fresh.locator('.home').waitFor({ state: 'hidden' })
      await fresh.locator('.rk-sound').hover()
      const track = await slider.boundingBox()
      await fresh.mouse.move(track.x + track.width * 0.9, track.y + track.height / 2)
      await fresh.mouse.down()
      await fresh.mouse.move(track.x + track.width * 0.5, track.y + track.height / 2, { steps: 4 })
      await fresh.mouse.up()
      // WebKit never focuses a dragged slider, so there the page keeps the keys.
      await fresh.waitForFunction(() => !document.activeElement.matches('input'))
      const set = await slider.inputValue()
      assert.ok(set > 20 && set < 80)
      assert.equal(await fresh.evaluate(() => localStorage.getItem('cheese-volume-v1')), set, 'a drag is saved')
      await fresh.keyboard.press(key)
      assert.equal(await fresh.locator('#skyline-cat').getAttribute('data-mode'), 'running', key + ' after a drag')
      assert.equal(await slider.inputValue(), set)
    }
    await fresh.keyboard.press('Escape')
    await fresh.locator('.rk-sound').hover()
    await slider.focus()
    await fresh.keyboard.press('Space')
    assert.equal(await fresh.locator('#skyline-cat').getAttribute('data-mode'), 'running', 'Space on the slider')
    assert.ok(await slider.isHidden())
    assert.equal(await focused(), 'rk-action')
    assert.deepEqual(errors, [])
    console.log(
      engine.name(),
      mobile ? 'touch' : 'mouse',
      'notice, mute, shared faders, keyboard, pause, reload and direct entry OK',
    )
  } finally {
    await browser.close()
  }
}

async function main() {
  const server = await serve()
  try {
    for (const engine of [chromium, webkit, firefox]) {
      if (!process.argv[2] || process.argv.includes(engine.name())) await check(engine, server.url)
    }
  } finally {
    server.close()
  }
}
main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
