const { chromium, webkit, firefox } = require('playwright-core'),
  assert = require('node:assert/strict')
const url = process.argv[2] || require('node:url').pathToFileURL(process.cwd() + '/dist/index.html').href

async function check(engine) {
  const browser = await engine.launch(engine === chromium ? { executablePath: engine.executablePath() } : {})
  try {
    for (const phone of [true, false]) {
      const context = await browser.newContext({
        viewport: phone ? { width: 390, height: 664 } : { width: 1280, height: 800 },
        hasTouch: phone,
      })
      const page = await context.newPage()
      page.setDefaultTimeout(5000)
      const issues = []
      const asked = []
      page.on('pageerror', (e) => issues.push(e.message))
      page.on('request', (r) => asked.push(r.url()))
      await page.goto(url)
      const home = page.locator('.home')
      const cat = page.locator('.cat button')
      const press = () => (phone ? cat.tap() : cat.click())
      const state = () => page.evaluate(() => [location.hash, document.querySelector('.home').hidden, document.querySelector('.night')?.hidden])
      const closed = () => page.waitForFunction(() => document.querySelector('.night').hidden)

      // A page of links first. Nothing of the game is on it or fetched for it.
      assert.equal(await page.locator('nav a:visible').count(), 6)
      assert.equal(await page.locator('.rk-stage').count(), 0)
      await page.waitForTimeout(500)
      assert.ok(!asked.some((u) => /cheese-rush|props|\.mp3/.test(u)), 'the game was fetched too early')
      // The head turns only follow a mouse, so a phone never downloads them.
      if (engine === chromium) assert.equal(asked.some((u) => /cheese-looks/.test(u)), !phone)
      if (!phone) {
        const box = await page.locator('.cat').boundingBox()
        const face = { x: box.x + box.width * 0.3, y: box.y + box.height * 0.12, width: box.width * 0.55, height: box.height * 0.36 }
        const views = []
        for (const move of [() => page.mouse.move(20, 780), () => page.mouse.move(1270, 780), () => cat.hover()]) {
          await move()
          await page.waitForTimeout(600)
          views.push((await page.screenshot({ clip: face })).toString('base64'))
        }
        assert.equal(new Set(views).size, 3, 'Cheese looks around and smiles')
      }

      // In through the cat, out by the button, Escape or the browser itself.
      await press()
      await home.waitFor({ state: 'hidden' })
      assert.deepEqual(await state(), ['#cheese', true, false])
      const mode = () => page.locator('#skyline-cat').getAttribute('data-mode')
      assert.equal(await mode(), 'ready')
      assert.equal(await page.evaluate(() => document.activeElement.className), 'rk-action')
      await page.keyboard.press('Space')
      assert.equal(await mode(), 'running')
      await page.keyboard.press('Escape')
      assert.deepEqual([await mode(), ...(await state())], ['ready', '#cheese', true, false])
      await page.keyboard.press('Escape')
      await closed()
      assert.deepEqual(await state(), ['', false, true])
      assert.equal(await page.evaluate(() => document.activeElement.parentNode.className), 'cat')
      await page.goForward()
      await home.waitFor({ state: 'hidden' })
      await page.locator('.rk-action').click()
      assert.equal(await mode(), 'running')
      await page.goBack()
      await closed()
      // The game stops and no longer listens for keys behind the links.
      assert.equal(await mode(), 'paused')
      await page.keyboard.press('r')
      assert.equal(await mode(), 'paused')
      await page.keyboard.press('Enter')
      await home.waitFor({ state: 'hidden' })
      assert.equal(await mode(), 'ready')
      await page.locator('.rk-home').click()
      await closed()
      assert.deepEqual(await state(), ['', false, true])
      assert.equal(asked.filter((u) => /cheese-rush/.test(u)).length, 1)

      // A direct address opens the game, and its way out still leads to the links.
      const direct = await context.newPage()
      await direct.goto(url + '#cheese')
      await direct.locator('.home').waitFor({ state: 'hidden' })
      await direct.locator('.rk-home').click()
      await direct.locator('.home').waitFor()
      assert.equal(new URL(direct.url()).hash, '')

      // Without the game the page is still a page of links, and a later try works.
      const offline = await context.newPage()
      let broken = true
      await offline.route(/cheese-rush/, (route) => (broken ? route.abort() : route.continue()))
      await offline.goto(url)
      await offline.locator('.cat button').click()
      await offline.waitForFunction(() => !document.querySelector('.night') && !location.hash)
      assert.equal(await offline.locator('nav a:visible').count(), 6)
      broken = false
      await offline.locator('.cat button').click()
      await offline.locator('.home').waitFor({ state: 'hidden' })
      assert.deepEqual(issues, [])

      const calm = await context.newPage()
      await calm.emulateMedia({ reducedMotion: 'reduce' })
      await calm.goto(url)
      await calm.waitForTimeout(500)
      const still = await calm.screenshot()
      await calm.waitForTimeout(700)
      assert.ok(still.equals(await calm.screenshot()), 'Cheese holds still')
      await context.close()
    }
    console.log(engine.name(), 'links first, Cheese opens and closes the game, history, offline and reduced motion passed')
  } finally {
    await browser.close()
  }
}
;(async () => {
  for (const engine of [chromium, webkit, firefox]) await check(engine)
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
