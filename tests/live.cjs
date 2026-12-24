// The live Cheese against the 3D model it comes from, and on the page.
// Software rendering is slow, so it only looks at a few poses.
const { chromium } = require('playwright-core')
const { buildSync } = require('esbuild')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const serve = require('./serve.cjs')

const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']

async function model(browser) {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.setContent(readFileSync('tools/toon/model.html', 'utf8'))
  await page.evaluate(
    buildSync({
      stdin: {
        contents: `import { live } from './src/live/live.mjs'; import * as rig from './src/live/rig.mjs'; window.now = { live, rig }`,
        resolveDir: '.',
      },
      bundle: true,
      write: false,
      format: 'iife',
      loader: { '.frag': 'text' },
    }).outputFiles[0].text,
  )
  const results = await page.evaluate(async () => {
    const w = 440
    const h = 465
    const home = { w: 880, h: 930, cam: now.rig.camHome, day: 1, rim: [1, 0.95, 0.72], ink: 4, dot: 8 }
    const run = { w: 440, h: 340, cam: now.rig.camRun, rim: [0.45, 0.95, 1], ink: 2.2, dot: 5, halo: 5 }
    const face = { roll: -0.1, hp: 0.02, yaw: 1.15 }
    const cases = [
      [
        'seated',
        home,
        w,
        h,
        now.rig.perch({}),
        {},
        { ...ledge(0, { yaw: 1.15, hp: 0.02 }), ...camHome, day: 1, rim: home.rim, ink: 2, out: 0.01, dot: 4 },
      ],
      [
        'paw up',
        home,
        w,
        h,
        now.rig.perch({ reach: 1, roll: -0.1, sway: 1 }),
        { mouth: 0.9 },
        { ...ledge(1, { ...face, paw: [0.62, 0.95, 0.34] }), ...camHome, day: 1, rim: home.rim, ink: 2, out: 0.01, dot: 4, mouth: 0.9 },
      ],
      ['running', run, 440, 340, now.rig.gallop(0.3), {}, { ...gallop(0.3), ...camRun, ink: 2.2, out: 5 }],
    ]
    const out = []
    for (const [name, look, w, h, pose, mood, old] of cases) {
      const canvas = document.createElement('canvas')
      const gpu = await now.live(canvas, look, { software: true, patience: 60000 })
      if (!gpu) return 'no GPU'
      gpu.resize(w)
      const pixels = (k) => {
        const flat = document.createElement('canvas')
        flat.width = w
        flat.height = h
        const c = flat.getContext('2d', { willReadFrequently: true })
        c.fillStyle = '#ffd33d'
        c.fillRect(0, 0, w, h)
        c.drawImage(k, 0, 0)
        return c.getImageData(0, 0, w, h).data
      }
      const a = pixels(draw(old, w, h))
      gpu.draw(pose, mood)
      const b = pixels(canvas)
      let cat = 0
      let off = 0
      for (let i = 0; i < a.length; i += 4) {
        const paper = [255, 211, 61].every((v, j) => Math.abs(a[i + j] - v) < 3 && Math.abs(b[i + j] - v) < 3)
        if (paper) continue
        cat++
        if (Math.max(...[0, 1, 2].map((j) => Math.abs(a[i + j] - b[i + j]))) > 60) off++
      }
      out.push([name, (off / cat) * 100])
      gpu.quit()
    }
    return out
  })
  assert.ok(Array.isArray(results), results)
  for (const [name, off] of results) assert.ok(off < 3, `${name}: ${off.toFixed(2)}% of the cat differs`)
  assert.deepEqual(errors, [])
  await page.close()
  console.log('live cat matches the model:', results.map(([n, v]) => n + ' ' + v.toFixed(2) + '%').join(', '), 'differs')
}

async function onPage(browser, origin) {
  const page = await browser.newPage({ viewport: { width: 640, height: 480 } })
  const errors = []
  const asked = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => asked.push(new URL(r.url()).pathname))
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      document.documentElement.dataset.software = ''
      // A software GPU can block the next animation frame longer than a
      // speech bubble lasts. Observe what actually appears as it changes.
      const bubble = document.querySelector('.cat span')
      window.spoken = []
      new MutationObserver(() => {
        if (bubble.classList.contains('on')) window.spoken.push(bubble.textContent)
      }).observe(bubble, { attributes: true, childList: true })
    })
    // Remember the drawing, to look at it and to break it later.
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (kind, options) {
      const c = get.call(this, kind, { ...options, ...(kind === 'webgl2' && { preserveDrawingBuffer: true }) })
      if (kind === 'webgl2') (window.drawings ??= []).push(c)
      return c
    }
  })
  await page.goto(origin)
  await page.locator('.home.playful').waitFor({ timeout: 40000 })
  const look = () => page.evaluate(() => document.querySelector('.cat canvas').toDataURL())
  await page.waitForFunction(() => window.spoken.includes('hi!'))
  await page.waitForTimeout(2200)
  await page.mouse.move(20, 20)
  await page.waitForTimeout(900)
  const left = await look()
  await page.waitForTimeout(400)
  assert.notEqual(left, await look(), 'the tail sways')
  await page.mouse.click(330, 20)
  await page.waitForFunction(() => window.spoken.some((text) => /^(tuna!!|got it!|churu~)$/.test(text)))
  assert.ok(!asked.some((path) => /moves|looks/.test(path)), 'a live Cheese needs no pictures')

  // The game keeps the live Cheese, and both survive a lost GPU.
  await page.locator('.cat button').click()
  await page.locator('#skyline-cat[data-mode=ready]').waitFor()
  // The second context belongs to both the live cat and the street.
  await page.waitForFunction(() => document.querySelector('.rk-world') === window.drawings[1]?.canvas, null, {
    timeout: 40000,
  })
  assert.equal(await page.evaluate(() => {
    const world = document.querySelector('.rk-world')
    const sky = document.querySelector('.rk-sky')
    return window.drawings.length === 2 && world.width === sky.width && world.height === sky.height
  }), true)
  assert.ok(!asked.some((path) => /plaid\.webp|flower\.webp/.test(path) && !/cut-/.test(path)))
  // Neither renderer has a pending animation to discover a lost context.
  // The visible title should still repaint with its fallback artwork.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.locator('.rk-pause[aria-pressed=true]').waitFor()
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
  // Hiding the game releases all its textures. The same program must
  // paint a full-size frame on re-entry even with reduced motion enabled.
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => document.querySelector('.night').hidden && window.drawings[1].canvas.width === 1)
  await page.locator('.cat button').click()
  await page.waitForFunction(() => {
    const world = document.querySelector('.rk-world')
    const sky = document.querySelector('.rk-sky')
    return world === window.drawings[1].canvas && world.width > 1 && world.width === sky.width
  })
  assert.equal(await page.evaluate(() => window.drawings.length), 2)
  await page.evaluate(() => window.drawings.forEach((gl) => gl.getExtension('WEBGL_lose_context').loseContext()))
  await page.waitForRequest(/cheese-plaid/, { timeout: 5000 }).catch(() => {})
  assert.ok(
    asked.some((path) => path.endsWith('/cheese-plaid.webp')),
    'the game falls back to pictures',
  )
  await page.locator('.rk-world').waitFor({ state: 'detached' })
  await page.keyboard.press('Escape')
  await page.waitForTimeout(1200)
  assert.ok(
    asked.some((path) => path.endsWith('/cheese-moves.webp')),
    'the page falls back to pictures',
  )
  assert.equal(await page.locator('.cat canvas').evaluate((c) => !!c.getContext('2d')), true)
  assert.deepEqual(errors, [])
  await page.close()
  console.log('live cat on the page: greets, sways, eats, plays and survives a lost GPU')
}

async function run() {
  const server = await serve()
  let browser
  try {
    browser = await chromium.launch({ executablePath: chromium.executablePath(), args })
    // One after the other: software rendering takes every core it can get.
    await onPage(browser, server.url)
    await model(browser)
  } finally {
    await browser?.close()
    server.close()
  }
}
run().catch((e) => {
  console.error(e)
  process.exit(1)
})
