import { buildSync, transformSync } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync } from 'node:zlib'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'

const source = (name) => readFileSync('src/' + name, 'utf8').trim()
const icons = [
  'favicon.ico',
  'favicon.svg',
  'favicon-16x16.png',
  'favicon-32x32.png',
  'assets/cheese.png',
  'assets/cheese-touch.png',
  'assets/rooftops.png',
  'assets/cheese-192.png',
  'assets/cheese-512.png',
  'assets/cheese-maskable.png',
]

function artwork() {
  const entries = new Map(icons.map((name) => [name, readFileSync('static/' + name)]))
  entries.set('apple-touch-icon.png', entries.get('assets/cheese-touch.png'))
  const manifest = readFileSync('static/site.webmanifest', 'utf8')
  const hash = createHash('sha256').update(manifest)
  for (const bytes of entries.values()) hash.update(bytes)
  const revision = hash.digest('hex').slice(0, 12)
  entries.set('site.webmanifest', Buffer.from(manifest.replaceAll('BRAND_REV', revision)))
  return { entries, revision }
}

export function render({ standalone = false, client } = {}, art = artwork()) {
  const js =
    client ??
    buildSync({
      entryPoints: ['src/web.mjs'],
      bundle: true,
      write: false,
      format: 'iife',
      charset: 'utf8',
      minify: true,
      target: 'es2020',
      legalComments: 'none',
    }).outputFiles[0].text
  const css = transformSync(source('style.css'), {
    loader: 'css',
    minify: true,
    charset: 'utf8',
    legalComments: 'none',
    target: ['safari14', 'firefox90', 'chrome90'],
  }).code
  const wordmark = readFileSync('src/wordmark.png').toString('base64')
  const home = art.entries.get('favicon-32x32.png').toString('base64')
  const html =
    source('page.html')
      .replace('<!-- STYLES -->', () => '<style>' + css.trim() + '</style>')
      .replace('<!-- GAME -->', () => source('body.html').replace(/>\s+</g, '><'))
      .replace('WORDMARK_DATA', () => wordmark)
      .replace('HOME_DATA', () => home)
      .replaceAll('BRAND_REV', art.revision)
      .replace('<!-- CODE -->', () => '<script>' + js.trim() + '</script>') + '\n'
  if (standalone)
    return html
      .replace(/^ *<link rel="(?:(?:apple-touch-)?icon|manifest)".*\n/gm, '')
      .replace(
        '</head>',
        '<link rel="icon" type="image/png" href="data:image/png;base64,' + home + '">\n</head>'
      )
  return html
}

export function files() {
  const art = artwork()
  const result = new Map([['index.html', Buffer.from(render({}, art))], ...art.entries])
  for (const file of ['robots.txt', 'sitemap.xml', '_headers', '_redirects'])
    result.set(file, readFileSync('static/' + file))
  return result
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--standalone')) {
    writeFileSync('seungil-kim.html', render({ standalone: true }))
  } else {
    const output = files()
    // The deployment directory is exclusively build output. Leave other user files intact.
    mkdirSync('dist/assets', { recursive: true })
    for (const entry of readdirSync('dist', { recursive: true, withFileTypes: true })) {
      if (entry.isDirectory()) continue
      const name = (entry.parentPath ?? entry.path).replaceAll('\\', '/') + '/' + entry.name
      if (!output.has(name.slice('dist/'.length))) throw new Error('Unexpected file in dist: ' + name)
    }
    for (const [name, data] of output) writeFileSync('dist/' + name, data)
    const html = output.get('index.html')
    console.log(
      'Built',
      output.size,
      'files. HTML:',
      html.length,
      'bytes,',
      brotliCompressSync(html).length,
      'Brotli bytes.'
    )
  }
}
