import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, webkit, firefox } from 'playwright-core'
import { studio, bundle } from '../tools/studio.mjs'

import generated from '../src/face-atlas.mjs'

const folder = mkdtempSync(join(tmpdir(), 'rooftops-studio-'))
const path = join(folder, 'studio.html')
const bake = await bundle(`
  import {faceAtlas} from './tools/cheese/pack.mjs'
  window.baked=faceAtlas()
`)

async function check(engine) {
  const browser = await engine.launch({ executablePath: engine.executablePath() })
  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 880 },
      locale: 'ko-KR',
      reducedMotion: 'reduce',
      hasTouch: true,
    })
    const issues = []
    page.setDefaultTimeout(8500)
    page.on('pageerror', (e) => issues.push(e.message.slice(-300)))
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) issues.push(r.url())
    })
    await page.goto(pathToFileURL(path).href)
    const el = (s) => page.locator(s)
    const click = async (s) => el(s).click()
    const txt = (s) => el(s).textContent()
    const image = (s) => el(s).evaluate((e) => e.toDataURL())
    assert.equal(await txt('#code'), 'A01')
    assert.equal(await el('.tile').count(), 16)
    await page.addScriptTag({ content: bake })
    assert.deepStrictEqual(await page.evaluate(() => window.baked), generated)
    await click('#card')
    const study = await image('#standard')
    await click('#published')
    assert.notEqual(await image('#standard'), study)
    if (engine === chromium) {
      // Gradients and fractional scaling round differently between Chromium
      // releases. Tab icons use neither and must match exactly. `edges` is the
      // share of pixels that may differ by more than a slight shade.
      for (const [selector, file, shade, edges] of [
        ['#mini', 'favicon-16x16.png', 0, 0],
        ['#standard', 'favicon-32x32.png', 0, 0],
        ['#og', 'rooftops.png', 8, 0],
        ['#ios', 'cheese-touch.png', 8, 0.01],
        ['#android', 'cheese-maskable.png', 8, 0],
      ]) {
        const bytes = readFileSync('tools/cheese/published/' + file).toString('base64')
        const matches = await el(selector).evaluate(async (source, [png, shade, edges]) => {
          const img = new Image()
          img.src = 'data:image/png;base64,' + png
          await img.decode()
          if (img.width !== source.width || img.height !== source.height) return false
          const copy = document.createElement('canvas')
          copy.width = img.width
          copy.height = img.height
          const ctx = copy.getContext('2d')
          ctx.drawImage(img, 0, 0)
          const frame = (c) => c.getImageData(0, 0, img.width, img.height).data
          const original = frame(source.getContext('2d'))
          const published = frame(ctx)
          let far = 0
          for (let i = 0; i < published.length; i += 4)
            if ([0, 1, 2, 3].some((n) => Math.abs(published[i + n] - original[i + n]) > shade)) far++
          return far <= edges * img.width * img.height
        }, [bytes, shade, edges])
        assert.ok(matches, file + ' differs from the preview')
      }
    }
    await click('#close')
    await click('[data-kind=all]')
    assert.equal(await el('.tile').count(), 192)
    await el('#type').selectOption('B')
    await el('#expression').selectOption('03')
    assert.equal(await el('.tile').count(), 1)
    assert.equal(await txt('#code'), 'B03')
    await click('#fav')
    await click('[data-kind=favorites]')
    assert.equal(await el('.tile').count(), 1)
    await click('[data-pose=face]')
    const start = await image('#stage')
    for (const s of ['#gap', '#eyeY', '#noseY']) {
      await click(s + ' button:last-child')
      assert.notEqual(await image('#stage'), start, s)
      await click('#reset')
      assert.equal(await image('#stage'), start, s)
    }
    await click('#ears')
    assert.notEqual(await image('#stage'), start)
    await click('#reset')
    await click('[data-pose=run]')
    const stride = await image('#stage')
    await click('#back')
    assert.equal(await el('#timeline').inputValue(), '36')
    assert.notEqual(await image('#stage'), stride)
    await click('#forward')
    assert.equal(await image('#stage'), stride)
    await click('[data-flower="1"]')
    if (engine === chromium) {
      for (const [format, w, h] of [
        ['sheet', 960, 224],
        ['head', 39, 28],
        ['sprite', 80, 56],
        ['page', 0, 0],
      ]) {
        await el('#format').selectOption(format)
        const event = page.waitForEvent('download')
        await click('#save')
        const data = readFileSync(await (await event).path())
        if (w) assert.deepEqual([data.readUInt32BE(16), data.readUInt32BE(20)], [w, h])
        else {
          const download = join(folder, 'game.html')
          writeFileSync(download, data)
          const other = await browser.newPage()
          try {
            await other.goto(pathToFileURL(download).href)
            assert.equal(await other.locator('main').getAttribute('data-scarf'), 'flower')
            await other.locator('.rk-action').click()
            assert.equal(await other.locator('main').getAttribute('data-mode'), 'running')
          } finally {
            await other.close()
          }
        }
      }
    }
    await click('#play')
    const game = page.frameLocator('iframe')
    await game.locator('.rk-action').waitFor()
    assert.equal(await game.locator('main').getAttribute('data-scarf'), 'flower')
    await game.locator('.rk-action').tap()
    assert.equal(await game.locator('main').getAttribute('data-mode'), 'running')
    await click('#close')
    for (const width of [320, 390, 540, 768, 891, 1080, 1440]) {
      await page.setViewportSize({ width, height: 800 })
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
        false,
        'overflow at ' + width
      )
    }
    assert.deepEqual(issues, [])
    console.log(engine.name(), 'offline studio, live atlas, gallery, pixel edits, scarves and game passed')
  } finally {
    await browser.close()
  }
}

try {
  writeFileSync(path, await studio())
  for (const engine of [chromium, webkit, firefox]) await check(engine)
} finally {
  rmSync(folder, { recursive: true })
}
