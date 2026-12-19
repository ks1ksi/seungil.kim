// Real requestAnimationFrame delivery and synchronous game work in the built site.
// This is a lab sample. It does not measure GPU execution or physical scanout.
import { chromium } from 'playwright-core'
import { Rooftops, STEP } from '../src/run.mjs'
import { drive } from '../tests/driver.mjs'

const url = process.argv[2] || new URL('../dist/index.html', import.meta.url).href
const seconds = 32
const seed = 75641872
const jumps = []
const game = new Rooftops((event) => {
  if (event === 'jump' || event === 'double') jumps.push(game.time)
}, seed)
while (game.status !== 'over' && game.time < seconds) {
  drive(game)
  game.step(STEP)
}

const browser = await chromium.launch({ executablePath: chromium.executablePath() })
try {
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
      const next = window.requestAnimationFrame.bind(window)
      window.measureFrame = next
      window.gameWork = []
      window.requestAnimationFrame = (cb) =>
        next((time) => {
          const before = performance.now()
          cb(time)
          window.gameWork.push(performance.now() - before)
        })
    }, seed)
    await page.goto(url)
    await page.waitForSelector('.rk-action')
    const stats = await page.evaluate(
      ({ jumps, seconds }) =>
        new Promise((resolve) => {
          let start,
            previous,
            index = 0
          const intervals = []
          const mode = () => document.querySelector('main').dataset.mode
          const action = document.querySelector('.rk-action')
          function sample(t) {
            if (start === undefined) {
              start = t
              window.gameWork.length = 0
            } else intervals.push(t - previous)
            previous = t
            const dt = (t - start) / 1000
            if (dt >= jumps[index]) {
              action.click()
              index++
            }
            if (dt < seconds && mode() === 'running') return window.measureFrame(sample)
            const percentiles = (times) => {
              times.sort((a, b) => a - b)
              return [0.5, 0.95, 0.99, 1].map(
                (p) => +(times[Math.ceil(times.length * p) - 1] || 0).toFixed(2)
              )
            }
            resolve({
              seconds: +dt.toFixed(2),
              frames: intervals.length,
              fps: +(intervals.length / dt).toFixed(1),
              score: document.querySelector('.rk-score b').textContent,
              mode: mode(),
              callbackMs: percentiles(window.gameWork),
              intervalMs: percentiles(intervals),
            })
          }
          window.measureFrame(sample)
        }),
      { jumps, seconds }
    )
    console.log(viewport, 'p50/p95/p99/max', stats)
    if (stats.mode !== 'running' || stats.seconds < seconds) process.exitCode = 1
    await page.close()
  }
} finally {
  await browser.close()
}
