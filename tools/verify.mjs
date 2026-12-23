// Opt-in verification of the actual public site. Compare to the rendered sources,
// not an HTTP status or the deployment message alone.
import assert from 'node:assert/strict'
import { files } from './build.mjs'

const origin = new URL(process.argv[2] || 'https://seungil.kim/')
const output = files()
const directives = (bytes) =>
  bytes
    .toString()
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter((x) => x && !x.startsWith('#'))
const types = {
  'index.html': /^text\/html\b/i,
  'sitemap.xml': /^(?:text|application)\/xml\b/i,
  'robots.txt': /^text\/plain\b/i,
  'favicon.ico': /^image\/(?:vnd\.microsoft\.icon|x-icon)\b/i,
  js: /^(?:text|application)\/javascript\b/i,
  webp: /^image\/webp\b/i,
  woff2: /^(?:font|application)\/(?:x-)?(?:font-)?woff2\b/i,
  mp3: /^audio\/mpeg\b/i,
  'site.webmanifest': /^application\/manifest\+json\b/i,
}

async function verify(name, expected) {
  const url = new URL(name === 'index.html' ? '' : name, origin)
  const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(25000) })
  assert.equal(response.status, 200, name + ' responded with HTTP ' + response.status)
  const file = url.pathname.slice(1) || 'index.html'
  assert.match(response.headers.get('content-type') || '', types[file] || types[file.split('.').pop()] || /^image\/png\b/i, name)
  const cache = response.headers.get('cache-control') || ''
  if (name === 'index.html') {
    assert.match(cache, /\bmax-age=0\b/)
    assert.match(cache, /must-revalidate/i)
    assert.doesNotMatch(response.headers.get('x-robots-tag') || '', /\b(noindex|none)\b/i)
  }
  if (/^assets\//.test(file)) assert.match(cache, /\bmax-age=31536000\b.*\bimmutable\b/)
  else if (/^(favicon|apple-touch-icon)/.test(file)) assert.match(cache, /\bmax-age=86400\b/)
  const deployed = Buffer.from(await response.arrayBuffer())
  // Cloudflare may prepend comments to robots.txt. All actual directives must match.
  if (name === 'robots.txt') assert.deepEqual(directives(deployed), directives(expected))
  else assert.ok(deployed.equals(expected), name + ' bytes differ from the build')
  console.log('OK', url.pathname + url.search, deployed.length, 'bytes')
}

const checks = new Map([...output].filter(([name]) => !name.startsWith('_')))
const pages = ['index.html', 'site.webmanifest', 'assets/cheese-rush.js'].map((file) => output.get(file).toString()).join('\n')
for (const [, asset] of pages.matchAll(/"(?:https:\/\/seungil\.kim)?\/?([^"\s]+\?v=[a-f\d]{12})\\?"/g)) {
  const path = asset.split('?')[0]
  assert.ok(output.has(path), path + ' is not built')
  checks.set(asset, output.get(path))
}
const queue = [...checks]
async function consume() {
  while (queue.length) await verify(...queue.shift())
}
await Promise.all(Array.from({ length: 5 }, consume))
const legacy = directives(output.get('_redirects'))
for (const rule of legacy) {
  const [from, to, status] = rule.split(/\s+/)
  const response = await fetch(new URL(from, origin), {
    redirect: 'manual',
    signal: AbortSignal.timeout(25000),
  })
  assert.equal(response.status, Number(status), from)
  assert.equal(new URL(response.headers.get('location'), origin).href, new URL(to, origin).href, from)
  assert.ok(checks.has(to.slice(1)))
  console.log('OK', from, '→', to)
}
console.log(origin.origin, checks.size, 'published URLs and', legacy.length, 'legacy redirects verified.')
