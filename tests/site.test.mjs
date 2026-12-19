import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { brotliCompressSync } from 'node:zlib'
import { files, render } from '../tools/build.mjs'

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
  assert.doesNotMatch(render({ standalone: true }), /<link[^>]+href="assets\//)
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
  assert.equal(links.pop(), 'mailto:me@ks1ksi.io')
  assert.deepEqual(links, meta.mainEntity.sameAs)
  assert.equal(meta.mainEntity.sameAs.at(-1), 'https://solved.ac/profile/ksi990302')
  assert.ok(html.includes('<link rel="canonical" href="' + site + '">'))
  assert.ok(html.includes('<meta property="og:image" content="' + site + 'assets/rooftops.png">'))
  assert.ok(html.includes('<h1><span>Seungil Kim</span>'))
  const name = Buffer.from(html.match(/class="rk-name" src="data:image\/png;base64,([^"]+)"/)[1], 'base64')
  assert.deepEqual([name.readUInt32BE(16), name.readUInt32BE(20)], [168, 34])
  assert.doesNotMatch(html, /WORDMARK_DATA|\.getImageData\(/)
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
