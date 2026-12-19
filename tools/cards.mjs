// The share card and icons use the exact sprites and skyline from the game.
// Keep the generated PNGs in source control so the build itself needs no browser.
import { chromium } from 'playwright-core'
import { buildSync } from 'esbuild'
import { mkdirSync, writeFileSync } from 'node:fs'
import { render } from './build.mjs'

mkdirSync('static/assets', { recursive: true })
const browser = await chromium.launch({ executablePath: chromium.executablePath() })
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  })
  await page.evaluate(() => {
    Math.random = () => 503246170 / 4294967296
  })
  // Read pixels here once. On the website the wordmark is already in the HTML
  // and the GPU never has to synchronize with a getImageData() call.
  const title = buildSync({
    stdin: {
      contents: `import {drawTitle} from './src/lettering.mjs'
      const canvas = document.createElement('canvas')
      drawTitle(canvas)
      window.wordmark = canvas.toDataURL('image/png')`,
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
  })
  await page.addScriptTag({ content: title.outputFiles[0].text })
  const pixels = await page.evaluate(() => window.wordmark.split(',')[1])
  writeFileSync('src/wordmark.png', Buffer.from(pixels, 'base64'))
  await page.setContent(render({ standalone: true }))
  await page.addStyleTag({
    content: `
    #skyline-cat {grid-template-rows:1fr}
    #skyline-cat :is(.rk-links,.rk-hud,.rk-invitation,.rk-cheese) {display:none}
    #skyline-cat .rk-menu {top:10%}
    #skyline-cat h1 {width:756px}
    #skyline-cat .rk-job {font-size:22px;margin-top:6px}
  `,
  })
  await page.waitForFunction(() => {
    const sky = document.querySelector('.rk-sky')
    return sky.clientHeight === 630 && Math.abs(sky.width / sky.height - 1200 / 630) < 0.01
  })
  await page.screenshot({ path: 'static/assets/rooftops.png' })
  for (const [name, size] of [
    ['cheese', 96],
    ['cheese-touch', 180],
  ]) {
    const data = await page.evaluate((size) => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = size
      const c = canvas.getContext('2d')
      c.imageSmoothingEnabled = false
      if (size === 180) {
        c.fillStyle = '#191538'
        c.fillRect(0, 0, size, size)
      }
      const cat = document.querySelector('.rk-home canvas')
      const scale = size === 180 ? 5 : 3
      const left = Math.round((size - cat.width * scale) / 2)
      const top = Math.round((size - cat.height * scale) / 2)
      c.drawImage(cat, left, top, cat.width * scale, cat.height * scale)
      return canvas.toDataURL('image/png').split(',')[1]
    }, size)
    writeFileSync('static/assets/' + name + '.png', Buffer.from(data, 'base64'))
  }
} finally {
  await browser.close()
}
