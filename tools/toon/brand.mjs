// The tab icons, home screen icons and social card of the link page.
// Run after npm run build: node tools/toon/brand.mjs && npm run build
import { chromium } from 'playwright-core'
import { writeFileSync } from 'node:fs'
import { files } from '../build.mjs'

const browser = await chromium.launch({
  executablePath: chromium.executablePath(),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const bytes = (url) => Buffer.from(url.split(',')[1], 'base64')
const model = await browser.newPage()
await model.goto(new URL('model.html', import.meta.url).href)
// Tabs get the face alone with a heavier line, the maskable icon a wider crop.
await model.evaluate(`window.face=(ink,fov,ty,tx=.36)=>draw({...ledge(0,{yaw:1.17,hp:.02}),day:1,rim:[1,.95,.72],ro:[3.6,2.0,8.6],ta:[tx,ty,.04],fov,ink,out:.01,dot:9},1024,1024)
window.bold=face(24,.072,1.6,.30);window.fine=face(9,.118,1.33);window.wide=face(9,.140,1.36)
window.icon=(size,{art=fine,radius=0}={})=>{const k=document.createElement('canvas');k.width=k.height=size;const c=k.getContext('2d');c.imageSmoothingQuality='high'
 if(radius){c.beginPath();c.roundRect(0,0,size,size,size*radius);c.clip()}
 c.fillStyle='#ffd33d';c.fillRect(0,0,size,size)
 let src=art;for(let n=512;n>=size*1.5;n/=2){const s=document.createElement('canvas');s.width=s.height=n;const d=s.getContext('2d');d.imageSmoothingQuality='high';d.drawImage(src,0,0,n,n);src=s}
 c.drawImage(src,0,0,size,size);return k.toDataURL()}`)
const icon = async (size, options = '{}') => bytes(await model.evaluate(`icon(${size},${options})`))
// Nothing survives being shrunk to 16 pixels, so these are placed one by one.
const pixels = `
 ..............
.KK..........KK.
.KOK........KOK.
.KPOK......KOPK.
.KPPOKKKKKKOPPK.
.KOOODODDODOOOK.
KOOOODOWWODOOOOK
KOOOOOOWWOOOOOOK
KOOGKOOWWOOGKOOK
KOOKKOWWWWOKKOOK
KOOKKWWWWWWKKOOK
KPPWWWWNNWWWWPPK
.KOWWWWKKWWWWOK.
..KKWWWWWWWWKK..
..RRKKKKKKKKRR..
 .RRYRRRRRRYRR.`
const paint = { '.': '#ffd33d', K: '#24103f', O: '#ff9f2e', D: '#e8611c', P: '#ff8fa8', W: '#fff6e4', G: '#ffffff', N: '#f0557c', R: '#e3203f', Y: '#ffd76a' }
const tiny = async () =>
  bytes(
    await model.evaluate(
      ([rows, paint]) => {
        const k = document.createElement('canvas')
        k.width = k.height = 16
        const c = k.getContext('2d')
        rows.forEach((row, y) =>
          [...row].forEach((key, x) => {
            if (!paint[key]) return
            c.fillStyle = paint[key]
            c.fillRect(x, y, 1, 1)
          })
        )
        return k.toDataURL()
      },
      [pixels.slice(1).split('\n'), paint]
    )
  )
const out = {
  'favicon-16x16.png': await tiny(),
  'favicon-32x32.png': await icon(32, '{art:bold,radius:.2}'),
  'assets/cheese.png': await icon(96, '{art:bold,radius:.2}'),
  'assets/cheese-touch.png': await icon(180),
  'assets/cheese-192.png': await icon(192, '{radius:.2}'),
  'assets/cheese-512.png': await icon(512, '{radius:.2}'),
  'assets/cheese-maskable.png': await icon(512, '{art:wide}'),
}
const sizes = [[16, out['favicon-16x16.png']], [32, out['favicon-32x32.png']], [48, await icon(48, '{art:bold,radius:.2}')]]
const head = Buffer.alloc(6 + 16 * sizes.length)
head.writeUInt16LE(1, 2)
head.writeUInt16LE(sizes.length, 4)
let offset = head.length
for (const [i, [size, data]] of sizes.entries()) {
  const p = 6 + 16 * i
  head[p] = head[p + 1] = size
  head.writeUInt16LE(1, p + 4)
  head.writeUInt16LE(32, p + 6)
  head.writeUInt32LE(data.length, p + 8)
  head.writeUInt32LE(offset, p + 12)
  offset += data.length
}
out['favicon.ico'] = Buffer.concat([head, ...sizes.map(([, data]) => data)])

// The card is the page itself, with the links reduced to their colours.
const card = await browser.newPage({ viewport: { width: 1200, height: 630 } })
const built = files()
await card.route('**/*', (route) => {
  const name = new URL(route.request().url()).pathname.slice(1) || 'index.html'
  const body = built.get(name)
  const type = name.endsWith('.html') ? 'text/html' : name.endsWith('.webp') ? 'image/webp' : 'application/octet-stream'
  return body ? route.fulfill({ body, contentType: type }) : route.abort()
})
await card.goto('http://card.test/')
await card.addStyleTag({ content: '.home{--row:26px!important;--name:222px!important;--cat:540px!important}.home a *{display:none!important}.home p{font-size:29px!important}.cat{right:-6px!important}.home header{padding-top:34px!important;gap:0!important}' })
await card.evaluate(() => document.fonts.ready)
await card.waitForTimeout(500)
out['assets/rooftops.png'] = await card.screenshot()
await browser.close()
for (const [name, data] of Object.entries(out)) {
  writeFileSync('static/' + name, data)
  console.log(name, data.length)
}
