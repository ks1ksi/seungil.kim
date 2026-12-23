// Render what Cheese eats on the link page, with the camera, light and ink of
// Cheese. Usage: node tools/toon/treats.mjs
// Then: python3 tools/toon/pack.py cheese-treats
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'

mkdirSync('tools/toon/raw', { recursive: true })
const SIZE = 440
const add = (name, who, turn, flap = 0) => [name, `food(${who},[${turn}],${SIZE},${SIZE},{flap:${flap}})`]
const list = [
  // Turned by the renderer, so that the light stays where it is.
  ...Array.from({ length: 8 }, (_, i) => add('tin' + i, 4, [(-i * Math.PI) / 4, 0.4])),
  add('open', 5, [0, 0.42]),
  add('empty', 6, [0, 0.42]),
  add('lid', 7, [0.4, 1]),
  ...[-0.9, -0.45, 0, 0.45, 0.9].map((bend, i) => add('fish' + i, 8, [0, 0.1], bend)),
  add('bone', 9, [0, 0.1]),
  ...[0, 0.25, 0.5, 0.75, 1].map((used, i) => add('churu' + i, 10, [-0.55, 0.05, 0.08], used)),
  add('chunk', 11, [0.2, 0.3]),
  add('cream', 12, [0, 0]),
  add('scale', 14, [0, 0, 0.4]),
  add('heart', 15, [0.1, 0, 0.25]),
]
const browser = await chromium.launch({
  executablePath: chromium.executablePath(),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const page = await browser.newPage()
page.on('pageerror', (e) => console.error(e))
await page.goto(new URL('model.html', import.meta.url).href)
await page.evaluate(() => (window.done = []))
for (const [name, code] of list) await page.evaluate(`done.push(['${name}',${code}])`)
// Trim, and pack in rows. A frame is its place and size on the sheet, then the
// offset of its corner from the middle of the untrimmed picture.
const [url, frames] = await page.evaluate((size) => {
  const boxes = done.map(([name, k]) => {
    const d = k.getContext('2d').getImageData(0, 0, size, size).data
    let [l, t, r, b] = [size, size, 0, 0]
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++)
        if (d[(y * size + x) * 4 + 3] > 6) {
          l = Math.min(l, x)
          r = Math.max(r, x + 1)
          t = Math.min(t, y)
          b = Math.max(b, y + 1)
        }
    if (!l || !t || r === size || b === size) throw new Error(name + ' does not fit')
    return { name, k, l, t, w: r - l, h: b - t }
  })
  boxes.sort((a, b) => b.h - a.h)
  let [x, y, row] = [0, 0, 0]
  const frames = {}
  for (const b of boxes) {
    if (x + b.w + 2 > 1400) (x = 0), (y += row + 2), (row = 0)
    frames[b.name] = [x, y, b.w, b.h, b.l - size / 2, b.t - size / 2]
    x += b.w + 2
    row = Math.max(row, b.h)
  }
  const sheet = document.createElement('canvas')
  sheet.width = 1400
  sheet.height = y + row
  const c = sheet.getContext('2d')
  for (const b of boxes) c.drawImage(b.k, b.l, b.t, b.w, b.h, ...frames[b.name].slice(0, 4))
  return [sheet.toDataURL(), frames]
}, SIZE)
await browser.close()
writeFileSync('tools/toon/raw/cheese-treats.png', Buffer.from(url.split(',')[1], 'base64'))
writeFileSync('src/home/treats.json', JSON.stringify(frames))
console.log(list.length, 'frames')
