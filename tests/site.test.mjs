import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { brotliCompressSync } from 'node:zlib'
import { files, render } from '../tools/build.mjs'
import { LIGHTS } from '../src/run.mjs'

const output = files()
const html = output.get('index.html').toString()
const site = 'https://seungil.kim/'

test('dist ships exactly the compiled site, with no stray local files', () => {
  const disk = readdirSync('dist', { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => ((entry.parentPath ?? entry.path).replaceAll('\\', '/') + '/' + entry.name).slice(5))
  assert.deepEqual(disk.sort(), [...output.keys()].sort())
  for (const [path, expected] of output)
    assert.ok(readFileSync('dist/' + path).equals(expected), path + ' is stale. Run npm run build')
  assert.doesNotMatch(html, /\b(?:localhost|file:\/\/|window\.openai|data-world=|planet\.frag)\b/)
  assert.ok(brotliCompressSync(html).length < 32 * 1024, 'Check initial load budget')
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
  assert.equal(links.length, LIGHTS)
  // The printed address must name the destination it opens.
  const shown = Array.from(html.matchAll(/<small>([^<]+)<\/small>/g), (m) => m[1])
  assert.equal(shown.length, LIGHTS)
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
  assert.ok(html.includes('<h1><span>Seungil Kim</span><svg class="rk-name"'))
  const art = JSON.parse(html.match(/data-art='([^']+)'/)[1])
  assert.deepEqual(Object.keys(art).sort(), ['cut-flower', 'cut-plaid', 'flower', 'letters', 'plaid', 'props', 'song'])
  for (const url of Object.values(art)) {
    assert.match(url, /^\/assets\/[\w-]+\.(?:webp|woff2|mp3)\?v=[0-9a-f]{12}$/)
    assert.ok(output.has(url.slice(1).split('?')[0]), url)
  }
  // What one visitor downloads for the game, without turning the sound on.
  const weight = ['plaid', 'props', 'cut-plaid', 'letters'].reduce(
    (sum, key) => sum + output.get(art[key].slice(1).split('?')[0]).length,
    0
  )
  assert.ok(weight < 560 * 1024, 'Check the artwork budget')
  assert.doesNotMatch(html, /FONT_DATA|FACE_DATA|ART_DATA|BRAND_REV|\.getImageData\(/)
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
