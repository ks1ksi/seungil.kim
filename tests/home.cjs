const { chromium, webkit, firefox } = require('playwright-core'),
  assert = require('node:assert/strict')
const serve = require('./serve.cjs')
const clips = require('../src/meows.json')
let url, server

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
      // Log the buffer, loop flag and the selected slice for packed sounds.
      await page.addInitScript(() => {
        window.contexts = []
        window.sounds = []
        window.notes = 0
        const beep = OscillatorNode.prototype.start
        OscillatorNode.prototype.start = function (...args) {
          window.notes++
          return beep.apply(this, args)
        }
        const Real = window.AudioContext
        if (!Real) return
        window.AudioContext = class extends Real {
          constructor(...args) {
            super(...args)
            window.contexts.push(this)
          }
        }
        const start = AudioBufferSourceNode.prototype.start
        AudioBufferSourceNode.prototype.start = function (...args) {
          window.sounds.push([this.buffer.duration, this.loop, args[1], args[2]])
          return start.apply(this, args)
        }
      })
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
      // Cheese says hello once, then looks around.
      // A cold shader cache can take longer than a DOM action. Give the
      // renderer its own startup budget, then check the actual greeting.
      await page.locator('.home.playful').waitFor({ timeout: 20000 })
      // The head turns only follow a mouse, so a phone never downloads them.
      // Nor does a fast GPU, which draws Cheese live without any sheet.
      const drawn = asked.some((u) => /cheese-moves/.test(u))
      if (engine === chromium) assert.equal(asked.some((u) => /cheese-looks/.test(u)), drawn && !phone)
      await page.locator('.cat .on').waitFor({ state: 'attached' })
      await page.waitForTimeout(2000)
      if (!phone) {
        const area = await page.locator('.cat').boundingBox()
        const face = { x: area.x + area.width * 0.3, y: area.y + area.height * 0.12, width: area.width * 0.55, height: area.height * 0.36 }
        const views = []
        for (const move of [() => page.mouse.move(20, 780), () => page.mouse.move(1270, 780), () => cat.hover()]) {
          await move()
          await page.waitForTimeout(600)
          views.push((await page.screenshot({ clip: face })).toString('base64'))
        }
        assert.equal(new Set(views).size, 3, 'Cheese looks around and smiles')
      }

      // Stroking Cheese makes it purr and is not a press.
      const speech = page.locator('.cat span')
      const says = (text) => page.waitForFunction((t) => document.querySelector('.cat .on')?.textContent === t, text)
      const box = await cat.boundingBox()
      const [x, y] = [box.x + box.width / 2, box.y + box.height * 0.35]
      const stroke = async () => {
        // A finger or a held button, moved over the fur. Real pointer events
        // from the browser are covered by hand; the order here is the same.
        await cat.evaluate(async (button, [x, y, touch]) => {
          const send = (type, dx) =>
            button.dispatchEvent(new PointerEvent(type, { clientX: x + dx, clientY: y, pointerType: touch ? 'touch' : 'mouse', isPrimary: true, bubbles: true }))
          send('pointerdown', 0)
          for (let i = 1; i < 40; i++) {
            send('pointermove', button.clientWidth * 0.3 * Math.sin(i / 2))
            await new Promise((done) => setTimeout(done, 12))
          }
          send('pointerup', 0)
          button.dispatchEvent(new MouseEvent('click', { detail: 1, bubbles: true }))
        }, [x, y, phone])
      }
      assert.equal(await page.evaluate(() => window.contexts.length), 0, 'silent until touched')
      await stroke()
      await says('purr~')
      const sounds = () => page.evaluate(() => window.sounds)
      assert.deepEqual((await sounds()).map(([, loop]) => loop), [true], 'one purr, however long the stroke')
      assert.equal(await home.isVisible(), true)
      assert.equal(new URL(page.url()).hash, '')
      assert.equal(await page.locator('#skyline-cat').count(), 0, 'petting does not mount a hidden game')
      assert.ok(!asked.some((u) => /props\.webp|cheese-plaid|cut-plaid|letters-ko/.test(u)), 'no game art on hover')
      if (!phone) await page.mouse.move(5, 5)
      await page.waitForTimeout(1500)

      // Treats asked for on the yellow are eaten. The tail minds being touched,
      // even where it hangs over a link, and the link still works.
      const spot = phone ? [40, 80] : [700, 60]
      await page.evaluate(() => {
        window.heard = new Set()
        const words = document.querySelector('.cat span')
        new MutationObserver(() => window.heard.add(words.textContent)).observe(words, { childList: true, characterData: true, subtree: true })
      })
      // Three throws bring all three treats, in any order. A new throw
      // deliberately cancels the previous meal, so wait for the actual bite.
      const calls = { 'tuna!!': clips.hello, 'got it!': clips.hey, 'churu~': clips.ask }
      for (let i = 0; i < 3; i++) {
        await (phone ? page.touchscreen.tap(...spot) : page.mouse.click(...spot))
        await page.waitForFunction(
          ([count, labels]) =>
            window.sounds.filter(([seconds]) => seconds > 5 && seconds < 5.6).length >= count &&
            labels.filter((word) => window.heard.has(word)).length >= count,
          [i + 1, Object.keys(calls)]
        )
      }
      const order = (await page.evaluate(() => [...window.heard])).filter((word) => Object.hasOwn(calls, word))
      assert.equal(order.length, 3, 'all three treats appeared')
      const meows = (await sounds()).filter(([seconds, loop]) => !loop && seconds < 4).map((sound) => sound.slice(2))
      assert.deepEqual(meows, order.map((word) => calls[word]), 'each treat gets its own call, in throw order')
      const bites = (await sounds()).filter(([seconds]) => seconds > 5 && seconds < 5.6)
      assert.equal(bites.length, 3, 'and every meal has its own sound')
      assert.equal(new Set(bites.map(([, , offset]) => offset)).size, 3, 'three distinct chewing clips')
      await page.waitForFunction(() => !document.querySelector('.fx'))
      await page.waitForTimeout(1100)
      // The speaker silences Cheese, feeds nobody, and is remembered.
      const speaker = page.locator('.home .sound')
      const loud = () => speaker.getAttribute('aria-pressed')
      const flip = () => (phone ? speaker.tap() : speaker.click())
      assert.equal(await loud(), 'true')
      await flip()
      assert.equal(await loud(), 'false')
      assert.equal(await page.evaluate(() => localStorage['cheese-sound-v1']), 'off')
      const before = (await sounds()).length
      await page.waitForTimeout(500)
      assert.equal(await page.locator('.fx').count(), 0)
      await (phone ? page.touchscreen.tap(...spot) : page.mouse.click(...spot))
      await page.waitForTimeout(900)
      assert.equal((await sounds()).length, before, 'muted')
      await flip()
      assert.equal(await loud(), 'true')
      await page.waitForFunction((n) => window.sounds.length > n, before)
      await page.waitForFunction(() => !document.querySelector('.fx'))
      await page.waitForTimeout(1300)
      const picture = await page.locator('.cat').boundingBox()
      const tail = [picture.x + picture.width * 0.17, picture.y + picture.height * 0.74]
      if (!phone) {
        await page.mouse.move(...tail)
        await says('hey!')
        assert.equal(await page.evaluate(([x, y]) => document.elementFromPoint(x, y).closest('a')?.className, tail), 'blog')
        await page.mouse.move(5, 5)
        await page.waitForTimeout(1000)
      }
      assert.equal(await home.isVisible(), true)
      assert.ok((await speech.getAttribute('aria-hidden')) === 'true')

      // In through the cat, out by the button, Escape or the browser itself.
      // On a slow line there is silence until the song is here, and no other tune.
      await page.route('**/rooftop-rush.mp3*', async (route) => {
        await new Promise((done) => setTimeout(done, 1200))
        await route.continue()
      })
      // Opening the game mid-throw must also cancel the meal's delayed effects.
      await (phone ? page.touchscreen.tap(...spot) : page.mouse.click(...spot))
      const entering = (await sounds()).length
      await press()
      await home.waitFor({ state: 'hidden', timeout: 15000 })
      assert.equal(await page.locator('.home .fx.pic').count(), 0)
      assert.deepEqual(await state(), ['#cheese', true, false])
      const mode = () => page.locator('#skyline-cat').getAttribute('data-mode')
      assert.equal(await mode(), 'ready')
      assert.equal(await page.evaluate(() => document.activeElement.className), 'rk-action')
      // Its music starts by itself, and stops at the way out.
      const music = (state) => page.waitForFunction((state) => window.contexts[1]?.state === state, state)
      await music('running')
      await page.waitForFunction(() => window.sounds.some(([seconds]) => seconds > 90))
      assert.ok(!(await sounds()).slice(entering).some(([seconds]) => seconds > 5 && seconds < 7), 'no chewing or purring in the game')
      assert.equal(await page.evaluate(() => window.notes), 0)
      assert.equal(await page.locator('.rk-sound').getAttribute('aria-pressed'), 'true')
      await page.keyboard.press('Space')
      assert.equal(await mode(), 'running')
      await page.keyboard.press('Escape')
      assert.deepEqual([await mode(), ...(await state())], ['ready', '#cheese', true, false])
      await page.keyboard.press('Escape')
      await closed()
      assert.deepEqual(await state(), ['', false, true])
      assert.equal(await page.evaluate(() => document.activeElement.parentNode.className), 'cat')
      // Hold the iris open with Play exposed but the transition unfinished.
      // The first tap must not be discarded or reset at the end of the reveal.
      await page.locator('.night').evaluate((night) => {
        night.animate = function (...args) {
          delete this.animate
          const opening = (window.opening = this.animate(...args))
          opening.pause()
          opening.currentTime = opening.effect.getTiming().duration * 0.85
          return opening
        }
      })
      await page.goForward()
      await page.waitForFunction(() => !!window.opening)
      assert.equal(await home.isVisible(), true)
      await page.locator('.rk-action').click()
      assert.equal(await mode(), 'running')
      await page.evaluate(() => window.opening.finish())
      await home.waitFor({ state: 'hidden' })
      assert.equal(await mode(), 'running')
      await page.goBack()
      await closed()
      await music('suspended')
      // The game stops and no longer listens for keys behind the links.
      assert.equal(await mode(), 'paused')
      await page.keyboard.press('r')
      assert.equal(await mode(), 'paused')
      await page.keyboard.press('Enter')
      await home.waitFor({ state: 'hidden' })
      assert.equal(await mode(), 'ready')
      await music('running')
      // Turned off in one place, it is off in the other, and stays off.
      await page.locator('.rk-sound').click()
      await music('suspended')
      await page.locator('.rk-home').click()
      await closed()
      assert.equal(await loud(), 'false')
      assert.deepEqual(await state(), ['', false, true])
      assert.equal(asked.filter((u) => /cheese-rush/.test(u)).length, 1)
      assert.deepEqual(issues, [])
      await page.close()

      // A direct address opens the game, and its way out still leads to the links.
      const direct = await context.newPage()
      const entry = new URL(url)
      entry.searchParams.set('from', 'test')
      entry.hash = 'cheese'
      const assets = []
      direct.on('request', (r) => assets.push(r.url()))
      await direct.goto(entry.href)
      await direct.locator('.home').waitFor({ state: 'hidden' })
      await direct.locator('.rk-cheese').waitFor({ state: 'visible' })
      assert.ok(!assets.some((u) => /cheese-(moves|looks)/.test(u)), 'only the game needs to animate')
      await direct.locator('.rk-home').click()
      await direct.locator('.home.playful').waitFor({ timeout: 20000 })
      assert.equal(new URL(direct.url()).hash, '')
      assert.equal(new URL(direct.url()).search, entry.search)
      await direct.close()

      // Without the game the page is still a page of links, and a later try works.
      const offline = await context.newPage()
      let reply = 'offline'
      const attempts = []
      await offline.route(/cheese-rush/, (route) => {
        attempts.push(route.request().url())
        if (reply === 'offline') return route.abort()
        if (reply === 'empty') return route.fulfill({ status: 200, contentType: 'application/javascript', body: '' })
        return route.continue()
      })
      await offline.goto(url)
      await offline.locator('.cat button').click()
      await offline.waitForFunction(() => !document.querySelector('.night') && !location.hash)
      assert.equal(await offline.locator('nav a:visible').count(), 6)
      reply = 'empty'
      await offline.locator('.cat button').evaluate((button) => button.click())
      await offline.waitForFunction(() => !document.querySelector('.night') && !location.hash)
      assert.equal(await offline.locator('nav a:visible').count(), 6)
      const empty = attempts.at(-1)
      reply = 'online'
      await offline.locator('.cat button').click()
      await offline.locator('.home').waitFor({ state: 'hidden' })
      assert.notEqual(attempts.at(-1), empty, 'bypass the cached empty script')
      assert.equal(new URL(attempts.at(-1)).searchParams.get('v'), new URL(empty).searchParams.get('v'))
      await offline.close()

      const calm = await context.newPage()
      await calm.emulateMedia({ reducedMotion: 'reduce' })
      await calm.goto(url)
      // Compare settled frames, even when WebKit takes time to warm up the GPU.
      await calm.locator('.home.playful').waitFor({ timeout: 20000 })
      await calm.evaluate(async () => {
        await document.fonts.ready
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
      })
      const still = await calm.screenshot()
      await calm.waitForTimeout(700)
      assert.ok(still.equals(await calm.screenshot()), 'Cheese holds still')
      await calm.emulateMedia({ reducedMotion: 'no-preference' })
      await calm.waitForTimeout(640)
      assert.ok(!still.equals(await calm.screenshot()), 'Cheese wakes when motion returns')
      await calm.emulateMedia({ reducedMotion: 'reduce' })
      await calm.waitForFunction(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
      await calm.evaluate(() => {
        const bubble = document.querySelector('.cat span')
        new MutationObserver(() => {
          if (bubble.classList.contains('on') && /^(tuna!!|crunch!|churu~)$/.test(bubble.textContent)) window.ate = true
        }).observe(bubble, { attributes: true, childList: true })
      })
      await calm.mouse.click(40, 80)
      assert.equal(await calm.locator('.fx').count(), 0)
      await calm.waitForFunction(() => window.ate)
      await context.close()
    }
    console.log(engine.name(), 'links first, purring, treats, tail, Cheese opens and closes the game, history, offline and reduced motion passed')
  } finally {
    await browser.close()
  }
}
;(async () => {
  server = await serve()
  url = process.argv[2] || server.url
  for (const engine of [chromium, webkit, firefox]) await check(engine)
})()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => server?.close())
