import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { brotliCompressSync } from 'node:zlib'
import { files, render } from '../tools/build.mjs'
import { LIGHTS } from '../src/run.mjs'

const output = files()
const html = output.get('index.html').toString()
const site = 'https://seungil.kim/'
const game = output.get('assets/cheese-rush.js').toString().replace(/\\(["'`])/g, '$1')

test('dist ships exactly the compiled site, with no stray local files', () => {
  const disk = readdirSync('dist', { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => ((entry.parentPath ?? entry.path).replaceAll('\\', '/') + '/' + entry.name).slice(5))
  assert.deepEqual(disk.sort(), [...output.keys()].sort())
  for (const [path, expected] of output)
    assert.ok(readFileSync('dist/' + path).equals(expected), path + ' is stale. Run npm run build')
  assert.doesNotMatch(html, /\b(?:localhost|file:\/\/|window\.openai|data-world=|planet\.frag)\b/)
  assert.ok(brotliCompressSync(html).length < 16 * 1024, 'Check initial load budget')
  assert.doesNotMatch(html, /<script[^>]+\bsrc=|<link[^>]+rel="(?:stylesheet|preload)"/i)
  const offline = render({ standalone: true })
  assert.doesNotMatch(offline, /<link[^>]+href="\/?(?:assets\/|site\.webmanifest|favicon|apple-touch-icon)/)
  assert.match(offline, /<link rel="icon"[^>]+href="data:image\/png;base64,/)
})

test('static profile, social card and public links stay in sync', () => {
  const meta = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])
  assert.equal(meta['@type'], 'ProfilePage')
  assert.equal(meta.url, site)
  assert.equal(meta.mainEntity.url, site)
  assert.equal(meta.mainEntity.name, 'Seungil Kim')
  assert.equal(meta.mainEntity.jobTitle, 'Software Engineer')
  const links = Array.from(html.matchAll(/<a [^>]*href="([^"]+)"/g), (m) => m[1])
  assert.equal(new Set(links).size, 6)
  assert.equal(links.length, 6)
  // The printed address must name the destination it opens.
  const shown = Array.from(html.matchAll(/<small>([^<]+)<\/small>/g), (m) => m[1])
  assert.equal(shown.length, 6)
  for (const [i, text] of shown.entries()) assert.ok(links[i].includes(text.replace(/^@/, '')), text)
  assert.equal(links.pop(), 'mailto:me@ks1ksi.io')
  assert.deepEqual(links, meta.mainEntity.sameAs)
  assert.equal(meta.mainEntity.sameAs.at(-1), 'https://solved.ac/profile/ksi990302')
  assert.ok(html.includes('<link rel="canonical" href="' + site + '">'))
  const tag = (key) => html.match(new RegExp('<meta (?:name|property)="' + key + '" content="([^"]+)"'))?.[1]
  assert.match(tag('og:image'), /^https:\/\/seungil\.kim\/assets\/rooftops\.png\?v=[0-9a-f]{12}$/)
  assert.equal(tag('og:image:type'), 'image/png')
  assert.equal(tag('og:image:width'), '1200')
  assert.equal(tag('og:image:height'), '630')
  assert.equal(meta.image, tag('og:image'))
  assert.equal(tag('twitter:card'), 'summary_large_image')
  for (const key of ['title', 'description', 'image', 'image:alt']) {
    assert.ok(tag('og:' + key))
    assert.equal(tag('twitter:' + key), tag('og:' + key))
  }
  assert.match(html, /<h1><span>Seungil<\/span> <span>Kim<\/span><\/h1>/)
  // The page is about the links. The game stays out of it until it is asked for.
  assert.doesNotMatch(html, /\brk-|PLAY|Cheese Rush/)
  const later = JSON.parse(html.match(/data-files='([^']+)'/)[1])
  assert.deepEqual(Object.keys(later).sort(), ['care', 'eats', 'game', 'live', 'looks', 'meow', 'moves', 'purr', 'treats'])
  for (const url of Object.values(later)) {
    assert.match(url, /^assets\/[\w-]+\.(?:webp|js|mp3)\?v=[0-9a-f]{12}$/)
    assert.ok(output.has(url.split('?')[0]), url)
  }
  assert.ok(brotliCompressSync(output.get('assets/cheese-rush.js')).length < 40 * 1024)
  assert.ok(output.get('assets/cheese-sits.webp').length < 24 * 1024)
  assert.ok(brotliCompressSync(output.get('assets/cheese-live.js')).length < 13 * 1024)
  assert.ok(brotliCompressSync(output.get('assets/cheese-care.js')).length < 7 * 1024)
  assert.ok(['meow', 'purr', 'eats'].reduce((sum, name) => sum + output.get('assets/cheese-' + name + '.mp3').length, 0) < 128 * 1024)
  // The game is only a game. Its gauge has one star per light.
  assert.doesNotMatch(game, /<a |<nav/)
  assert.equal(game.match(/<div class="rk-lights"[^>]*>((?:<i><\/i>)+)<\/div>/)[1].length / 7, LIGHTS)
  const art = JSON.parse(game.match(/data-art='([^']+)'/)[1])
  assert.deepEqual(Object.keys(art).sort(), ['cut-flower', 'cut-plaid', 'flower', 'letters', 'live', 'meow', 'plaid', 'props', 'song'])
  for (const url of Object.values(art)) {
    assert.match(url, /^\/assets\/[\w-]+\.(?:webp|woff2|mp3|js)\?v=[0-9a-f]{12}$/)
    assert.ok(output.has(url.slice(1).split('?')[0]), url)
  }
  // What one visitor downloads for the game, without turning the sound on.
  const weight = ['plaid', 'props', 'cut-plaid', 'letters'].reduce(
    (sum, key) => sum + output.get(art[key].slice(1).split('?')[0]).length,
    0
  )
  assert.ok(weight < 300 * 1024, 'Check the artwork budget')
  assert.doesNotMatch(html + game, /[A-Z]+_(?:DATA|FONT|FILES|URL|REV)\b|GAME_(?:CSS|HTML)|\.getImageData\(/)
  assert.doesNotMatch(html, /noindex|nofollow/i)
  assert.ok(output.get('robots.txt').includes('Sitemap: ' + site + 'sitemap.xml'))
  assert.ok(output.get('sitemap.xml').includes('<loc>' + site + '</loc>'))
  for (const [asset, width, height] of [
    ['rooftops', 1200, 630],
    ['cheese', 96, 96],
    ['cheese-touch', 180, 180],
  ]) {
    const png = output.get('assets/' + asset + '.png')
    assert.equal(png.toString('ascii', 1, 4), 'PNG')
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [width, height])
  }
})

test('every picture of Cheese lies where its sheet has it', () => {
  // Lossless WebP keeps its size in the first bytes after the signature.
  const size = (name) => {
    const bytes = output.get('assets/' + name)
    assert.equal(bytes.toString('latin1', 12, 16), 'VP8L', name)
    const bits = bytes.readUInt32LE(21)
    return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1]
  }
  const frames = JSON.parse(readFileSync('src/home/frames.json', 'utf8'))
  // The idle compositor restores the neutral tail from the original image.
  assert.deepEqual(size('cheese-sits.webp'), [880, 930])
  for (const [name, frame] of Object.entries(frames)) {
    if (name.startsWith('tail')) assert.deepEqual(frame.slice(2), frames.tail1.slice(2), name + ' has the same destination')
  }
  const treats = JSON.parse(readFileSync('src/home/treats.json', 'utf8'))
  const [wide, high] = size('cheese-treats.webp')
  for (const [name, [x, y, w, h]] of Object.entries(treats)) assert.ok(w > 0 && h > 0 && x + w <= wide && y + h <= high, name)
  for (const [sheet, mine] of [
    ['cheese-looks.webp', (name) => /^g\d/.test(name)],
    ['cheese-moves.webp', (name) => !/^g\d/.test(name)],
  ]) {
    const boxes = Object.entries(frames).filter(([name]) => mine(name))
    const edge = (at, by) => Math.max(...boxes.map(([, box]) => box[at] + box[by]))
    assert.deepEqual([edge(0, 4), edge(1, 5)], size(sheet), sheet)
    for (const [i, [name, a]] of boxes.entries()) {
      assert.ok(a[4] > 0 && a[5] > 0, name + ' has a size')
      for (const [other, b] of boxes.slice(i + 1)) {
        const apart = a[0] + a[4] <= b[0] || b[0] + b[4] <= a[0] || a[1] + a[5] <= b[1] || b[1] + b[5] <= a[1]
        assert.ok(apart, name + ' covers ' + other)
      }
    }
  }
})

test('no file is kept so long that a bad answer during a deployment sticks', () => {
  const ages = Array.from(output.get('_headers').toString().matchAll(/^\/assets\/\*\n(?: .*\n)*? +Cache-Control: (.*)$/gm), (m) => m[1])
  assert.equal(ages.length, 1)
  assert.ok(Number(ages[0].match(/max-age=(\d+)/)[1]) <= 3600)
  assert.doesNotMatch(ages[0], /immutable/)
})
