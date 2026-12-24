// Replay the same number of full-resolution frames on fast and slow hosts.
// Only the game's simulation timestamp is fixed. Browser frame intervals and
// synchronous callback costs use real time, without measuring physical scanout.
import { chromium } from 'playwright-core'
import { Rooftops, STEP } from '../src/run.mjs'
import { drive } from '../tests/driver.mjs'
import serve from '../tests/serve.cjs'

const seconds = 32
const args = process.argv.slice(2)
const hz = args.includes('--hz=120') ? 120 : 60
const target = args.find((arg) => !arg.startsWith('--'))
if (args.some((arg) => arg.startsWith('--') && !['--hz=60', '--hz=120'].includes(arg))) {
  throw Error('Usage: npm run bench -- [--hz=60|--hz=120] [URL]')
}
const seed = 75641872
const jumps = []
const game = new Rooftops((event) => {
  if (event === 'jump' || event === 'double') jumps.push(game.time)
}, seed)
while (game.status !== 'over' && game.time < seconds) {
  drive(game, { lead: 0 })
  game.step(STEP)
}

const server = target ? null : await serve()
let browser
try {
  const url = new URL(target || server.url)
  url.hash = 'cheese'
  browser = await chromium.launch({ executablePath: chromium.executablePath() })
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    const page = await browser.newPage({ viewport, deviceScaleFactor: 2 })
    page.on('pageerror', (e) => {
      console.error(e)
      process.exitCode = 1
    })
    await page.addInitScript((seed) => {
      Math.random = () => seed / 4294967296
      localStorage['cheese-sound-v1'] = 'off'
      localStorage['seoul-rooftops-best-score-v3'] = '5'
      const next = window.requestAnimationFrame.bind(window)
      window.measureFrame = next
      // Several callbacks can share one browser frame.
      window.gameWork = new Map()
      window.requestAnimationFrame = (cb) =>
        next((time) => {
          if (window.replayTime === undefined) return cb(time)
          const before = performance.now()
          cb(window.replayTime)
          const cost = performance.now() - before
          window.gameWork.set(time, (window.gameWork.get(time) || 0) + cost)
        })
    }, seed)
    await page.goto(url.href)
    await page.locator('.home').waitFor({ state: 'hidden' })
    await page.locator('.rk-cheese').waitFor({ state: 'visible' })
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(600)
    const stats = await page.evaluate(
      ({ jumps, seconds, hz }) =>
        new Promise((resolve) => {
          let start,
            previous,
            index = 0
          const intervals = []
          const root = document.querySelector('#skyline-cat')
          const mode = () => root.dataset.mode
          const sky = root.querySelector('.rk-sky')
          const sizes = new Set()
          const renderers = new Set()
          const action = document.querySelector('.rk-action')
          function sample(t) {
            if (start === undefined) start = t
            else intervals.push(t - previous)
            sizes.add(sky.width + 'x' + sky.height)
            renderers.add(sky.previousElementSibling?.classList.contains('rk-world') ? 'WebGL 2' : 'Canvas 2D')
            previous = t
            const played = intervals.length / hz
            window.replayTime = start + played * 1000
            if (played >= jumps[index]) {
              action.click()
              index++
            }
            if (played < seconds && mode() === 'running') return window.measureFrame(sample)
            const elapsed = (t - start) / 1000
            const percentiles = (times) => {
              times.sort((a, b) => a - b)
              return [0.5, 0.95, 0.99, 1].map(
                (p) => +(times[Math.ceil(times.length * p) - 1] || 0).toFixed(2)
              )
            }
            resolve({
              replayHz: hz,
              compositor: [...renderers],
              simulationSeconds: +played.toFixed(2),
              wallSeconds: +elapsed.toFixed(2),
              frames: intervals.length,
              fps: +(intervals.length / elapsed).toFixed(1),
              score: document.querySelector('.rk-score b').textContent,
              mode: mode(),
              canvasPixels: [...sizes],
              callbackMs: percentiles([...window.gameWork.values()]),
              intervalMs: percentiles(intervals),
            })
          }
          window.measureFrame(sample)
        }),
      { jumps, seconds, hz }
    )
    console.log(viewport, 'p50/p95/p99/max', stats)
    if (stats.mode !== 'running' || stats.score !== String(game.score) || stats.frames !== seconds * hz || stats.canvasPixels.length !== 1) process.exitCode = 1
    await page.close()
  }
} finally {
  await browser?.close()
  server?.close()
}
