// Render the 3D Cheese, the pigeon, stars and paws to the sprite sheets the page
// loads. Needs WebGL 2, so it runs in Chromium. Usage:
//   node tools/toon/bake.mjs plaid flower props cut-plaid cut-flower inline
// Then: python3 tools/toon/pack.py
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const cat = (outfit) => {
  const o = `...camRun,outfit:${outfit},ink:2.2,out:5`
  const list = []
  const add = (name, pose, extra = '') => list.push([name, `draw({...${pose},${o}${extra}},440,340)`])
  for (let i = 0; i < 12; i++) add('run' + i, `gallop(${i / 12})`, i % 12 < 4 ? ',mouth:.5' : '')
  for (let i = 0; i < 3; i++) add('up' + i, `UP(${i / 3})`, ',mouth:.8')
  for (let i = 0; i < 3; i++) add('down' + i, `DOWN(${i / 3})`)
  for (let i = 0; i < 4; i++) add('dash' + i, `DASH(${i / 4})`, ',mouth:1,oc:[1,.9,.4],out:7')
  for (let i = 0; i < 6; i++) add('sit' + i, `sit(${i / 6})`)
  add('blink', 'sit(0)', ',eyeL:2,eyeR:2')
  add('happy', 'sit(.2,{roll:-.12})', ',eyeL:1,eyeR:1,mouth:1')
  add('hit', 'sit(.6,{roll:.2,hp:-.08})', ',eyeL:2,eyeR:2,mouth:.7')
  return list
}
const cut = (outfit) =>
  [0, 1].map((wink) => [
    'cut' + wink,
    `draw({...pose({ph:.1,pit:.35,yaw:1.12,hp:-.02,roll:-.16,feet:[[-.5,-.4],[-.4,-.5],[.5,-.3],[.5,-.3]]}),outfit:${outfit},ro:[3.3,1.35,4.6],ta:[.62,1.34,0],fov:.215,dot:6,ink:3.2,out:8,eyeL:${wink},mouth:${wink ? 1.25 : 0}},960,660)`,
  ])
const night = 'day:0,rim:[.45,.95,1.],fov:.09,ink:2.4,out:5,dot:4'
const sheets = {
  plaid: ['cheese-plaid', 1840, cat(0)],
  flower: ['cheese-flower', 1840, cat(1)],
  'cut-plaid': ['cut-plaid', 1000, cut(0)],
  'cut-flower': ['cut-flower', 1000, cut(1)],
  props: [
    'props',
    1240,
    [
      ...[-0.9, -0.35, 0.25].map((flap, i) => [
        'bird' + i,
        `draw({who:1,ro:[-3.2,2.2,8.6],ta:[-.1,1.15,0],fov:.25,flap:${flap},dot:6,ink:2.5,out:6},400,354)`,
      ]),
      ...[0, 1, 2, 3, 4].map((i) => [
        'coin' + i,
        `draw({who:2,ro:[1.2,.6,6],ta:[0,0,0],fov:.23,flap:${-1.1 + i * 0.5},ink:2.4,out:5,dot:4},116,116)`,
      ]),
      // The same models as in treats.mjs, with the light of the night.
      ...[-0.7, 0, 0.7].map((bend, i) => ['fish' + i, `food(13,[.1,.1],150,130,{flap:${bend},${night}})`]),
      ...[-0.6, -0.2, 0.2, 0.6].map((spin, i) => ['churu' + i, `food(10,[-.42,.05,${spin}],130,150,{${night}})`]),
      ['paw', 'draw({who:3,ro:[5,.6,2.2],ta:[-.15,0,0],fov:.25,dot:5,out:6,oc:[1,.9,.4]},300,280)'],
      ['bigpaw', 'draw({who:3,ro:[6,.2,.9],ta:[-.1,.05,0],fov:.17,dot:7,ink:3.2,out:9},560,535)'],
    ],
  ],
}
const mapFile = 'src/toon/frames.json'
const browser = await chromium.launch({
  executablePath: chromium.executablePath(),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const wanted = process.argv.slice(2)
for (const key of wanted.filter((k) => k !== 'inline')) {
  const [file, width, list] = sheets[key]
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.error(e))
  await page.goto(new URL('model.html', import.meta.url).href)
  await page.evaluate(() => (window.done = []))
  for (const [name, code] of list) await page.evaluate(`done.push([${JSON.stringify(name)},${code}])`)
  // Trim to the visible pixels and pack in rows. Each frame keeps the offset
  // of its top left corner from the untrimmed picture.
  const [url, frames] = await page.evaluate((width) => {
    const boxes = done.map(([name, k]) => {
      const { width: w, height: h } = k
      const d = k.getContext('2d').getImageData(0, 0, w, h).data
      let l = w,
        t = h,
        r = 0,
        b = 0
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
          if (d[(y * w + x) * 4 + 3] > 6) {
            l = Math.min(l, x)
            r = Math.max(r, x + 1)
            t = Math.min(t, y)
            b = Math.max(b, y + 1)
          }
      return { name, k, l, t, w: r - l, h: b - t }
    })
    boxes.sort((a, b) => b.h - a.h)
    let x = 0,
      y = 0,
      row = 0
    const frames = {}
    for (const b of boxes) {
      if (x + b.w + 2 > width) {
        x = 0
        y += row + 2
        row = 0
      }
      frames[b.name] = [x, y, b.w, b.h, b.l, b.t]
      x += b.w + 2
      row = Math.max(row, b.h)
    }
    const sheet = document.createElement('canvas')
    sheet.width = width
    sheet.height = y + row
    const c = sheet.getContext('2d')
    for (const b of boxes) c.drawImage(b.k, b.l, b.t, b.w, b.h, ...frames[b.name].slice(0, 4))
    return [sheet.toDataURL(), frames]
  }, width)
  const bytes = Buffer.from(url.split(',')[1], 'base64')
  mkdirSync('tools/toon/raw', { recursive: true })
  writeFileSync('tools/toon/raw/' + file + '.png', bytes)
  const map = existsSync(mapFile) ? JSON.parse(readFileSync(mapFile)) : {}
  // Both scarves share one layout, and so do both close-ups.
  if (!key.endsWith('flower')) Object.assign(map, frames)
  else for (const name in frames) if (String(map[name]) !== String(frames[name])) throw new Error('Layout differs: ' + name)
  writeFileSync(mapFile, JSON.stringify(map))
  console.log(file, bytes.length, 'bytes')
  await page.close()
}
if (wanted.includes('inline')) {
  const page = await browser.newPage()
  await page.goto(new URL('model.html', import.meta.url).href)
  for (const [file, code] of [
    ['cheese-first.png', 'draw({...sit(0),...camRun,ink:2.4,out:5.5},440,340)'],
  ]) {
    const url = await page.evaluate(code + '.toDataURL()')
    // tools/toon/first.py turns these into the small inlined picture.
    writeFileSync('/tmp/' + file, Buffer.from(url.split(',')[1], 'base64'))
  }
}
await browser.close()
