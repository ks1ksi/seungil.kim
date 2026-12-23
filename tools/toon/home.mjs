// Render Cheese on the ledge of the link page.
// Usage: node tools/toon/home.mjs [moves] [looks]. Without a name it bakes both.
// Then: python3 tools/toon/pack.py
// One full picture, then only the pixels that change: the swaying tail, a
// blink, a smile, and a grid of head turns for people with a mouse.
import { chromium } from 'playwright-core'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

mkdirSync('tools/toon/raw', { recursive: true })
const W = 880
const H = 930
const look = `...camHome,day:1,rim:[1,.95,.72],ink:4,out:.01,dot:8`
const turns = [0.5, 0.72, 0.94, 1.15, 1.36, 1.57, 1.78]
const tilts = [0.24, 0.02, -0.26]
const front = 'yaw:1.15,hp:.02'
const rest = `draw({...ledge(0,{${front}}),${look}},${W},${H})`
const small = [
  ...[-1, -0.75, -0.5, -0.25, 0.25, 0.5, 0.75, 1].map((k) => ['tail' + k, `draw({...ledge(${k},{${front}}),${look}},${W},${H})`]),
  ['blink', `draw({...ledge(0,{${front}}),${look},eyeL:2,eyeR:2},${W},${H})`],
  ['smile', `draw({...ledge(0,{${front},roll:-.1}),${look},eyeL:1,eyeR:1,mouth:1},${W},${H})`],
  // Petted, fed, startled, sleepy, and a paw for hello.
  ...Object.entries({
    purr0: ['roll:-.22', 'eyeL:1,eyeR:1'],
    purr1: ['roll:.16,hp:.12', 'eyeL:1,eyeR:1'],
    reach: ['paw:[.62,.95,.34],roll:-.1', 'mouth:.9'],
    chew: ['hp:-.05', 'eyeL:1,eyeR:1,mouth:.45'],
    shock: ['yaw:1.42,hp:-.04', 'eyeL:3,eyeR:3,mouth:.5'],
    want: ['hp:.07', 'mouth:.85'],
    dip0: ['low:.36,hp:-.40,roll:.05', 'eyeL:1,eyeR:1,mouth:.6'],
    dip1: ['low:.3,hp:-.32,roll:-.07', 'eyeL:1,eyeR:1,mouth:.1'],
    lick0: ['hp:.07,roll:.09', 'eyeL:1,eyeR:1,tongue:1'],
    lick1: ['roll:.04', 'eyeL:1,eyeR:1,tongue:.25'],
    yawn: ['hp:.16,roll:.06', 'eyeL:2,eyeR:2,mouth:1.35'],
    doze: ['low:.2,hp:-.2,roll:.12', 'eyeL:2,eyeR:2'],
    wave0: ['paw:[.58,.98,.52],roll:-.14', 'mouth:.6'],
    wave1: ['paw:[.72,.86,.60],roll:-.06', 'mouth:.6'],
  }).map(([name, [body, face]]) => [name, `draw({...ledge(0,{${front},${body}}),${look},${face}},${W},${H})`]),
]
const gaze = tilts.flatMap((hp, j) =>
  turns.map((yaw, i) => ['g' + j + i, `draw({...ledge(0,{yaw:${yaw},hp:${hp}}),${look}},${W},${H})`])
)
const browser = await chromium.launch({
  executablePath: chromium.executablePath(),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const wanted = process.argv.slice(2)
const want = (name) => !wanted.length || wanted.includes(name)
const frames = JSON.parse(readFileSync('src/home/frames.json', 'utf8'))
async function sheet(list, file, whole) {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.error(e))
  await page.goto(new URL('model.html', import.meta.url).href)
  await page.evaluate(`window.base=${rest};window.done=[]`)
  for (const [name, code] of list) await page.evaluate(`done.push([${JSON.stringify(name)},${code}])`)
  const [url, still, map] = await page.evaluate(() => {
    const { width: w, height: h } = base
    const pixels = (k) => k.getContext('2d').getImageData(0, 0, w, h).data
    const a = pixels(base)
    // The whole tail shares a box, because its frames meet the still picture.
    const boxes = {}
    for (const [name, k] of done) {
      const kind = name.startsWith('tail') ? 'tail' : name
      const b = pixels(k)
      const box = (boxes[kind] ??= [w, h, 0, 0])
      for (let y = 0, i = 0; y < h; y++)
        for (let x = 0; x < w; x++, i += 4)
          if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) + Math.abs(a[i + 3] - b[i + 3]) > 6) {
            box[0] = Math.min(box[0], x - 1)
            box[1] = Math.min(box[1], y - 1)
            box[2] = Math.max(box[2], x + 2)
            box[3] = Math.max(box[3], y + 2)
          }
    }
    // Looking straight ahead is the still picture itself and changes nothing.
    for (const box of Object.values(boxes)) if (box[2] <= box[0]) box.splice(0, 4, 0, 0, 2, 2)
    const place = []
    let x = 0,
      y = 0,
      row = 0
    for (const [name, k] of done) {
      const [l, t, r, b] = boxes[name.startsWith('tail') ? 'tail' : name]
      if (x + r - l > 2400) (x = 0), (y += row), (row = 0)
      place.push([name, k, x, y, l, t, r - l, b - t])
      x += r - l
      row = Math.max(row, b - t)
    }
    const out = document.createElement('canvas')
    out.width = Math.max(...place.map((p) => p[2] + p[6]))
    out.height = y + row
    const c = out.getContext('2d')
    for (const [, k, x, y, l, t, w, h] of place) c.drawImage(k, l, t, w, h, x, y, w, h)
    return [
      out.toDataURL(),
      base.toDataURL(),
      Object.fromEntries(place.map(([name, , ...box]) => [name, box])),
    ]
  })
  Object.assign(frames, map)
  const save = (name, data) => {
    const bytes = Buffer.from(data.split(',')[1], 'base64')
    writeFileSync('tools/toon/raw/' + name, bytes)
    console.log(name, bytes.length, 'bytes')
  }
  save(file, url)
  if (whole) save(whole, still)
  await page.close()
}
await Promise.all([
  want('moves') && sheet(small, 'cheese-moves.png', 'cheese-sits.png'),
  want('looks') && sheet(gaze, 'cheese-looks.png'),
])
await browser.close()
writeFileSync('src/home/frames.json', JSON.stringify(frames))
console.log(JSON.stringify(frames).slice(0, 400))
