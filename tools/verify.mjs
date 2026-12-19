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
}

async function verify(name, expected) {
  const url = new URL(name === 'index.html' ? '' : name, origin)
  const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(25000) })
  assert.equal(response.status, 200, name + ' responded with HTTP ' + response.status)
  assert.match(response.headers.get('content-type') || '', types[name] || /^image\/png\b/i, name)
  const cache = response.headers.get('cache-control') || ''
  if (name === 'index.html') {
    assert.match(cache, /\bmax-age=0\b/)
    assert.match(cache, /must-revalidate/i)
    assert.doesNotMatch(response.headers.get('x-robots-tag') || '', /\b(noindex|none)\b/i)
  }
  if (name.startsWith('assets/')) assert.match(cache, /\bmax-age=86400\b/)
  const deployed = Buffer.from(await response.arrayBuffer())
  // Cloudflare may prepend comments to robots.txt. All actual directives must match.
  if (name === 'robots.txt') assert.deepEqual(directives(deployed), directives(expected))
  else assert.ok(deployed.equals(expected), name + ' bytes differ from the build')
  console.log('OK', url.pathname, deployed.length, 'bytes')
}

const checks = [...output].filter(([name]) => name !== '_headers')
await Promise.all(checks.map(([name, data]) => verify(name, data)))
console.log(origin.origin, checks.length, 'published files verified.')
