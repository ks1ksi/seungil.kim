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
// Loaded by the page itself, after the links are on screen.
const art = {
  plaid: 'cheese-plaid.webp',
  flower: 'cheese-flower.webp',
  props: 'props.webp',
  'cut-plaid': 'cut-plaid.webp',
  'cut-flower': 'cut-flower.webp',
  letters: 'letters-ko.woff2',
  song: 'rooftop-rush.mp3',
}

function artwork() {
  const loaded = Object.values(art).map((name) => 'assets/' + name)
  const entries = new Map([...icons, ...loaded].map((name) => [name, readFileSync('static/' + name)]))
  entries.set('apple-touch-icon.png', entries.get('assets/cheese-touch.png'))
  const manifest = readFileSync('static/site.webmanifest', 'utf8')
  const hash = createHash('sha256').update(manifest)
  for (const bytes of entries.values()) hash.update(bytes)
  const revision = hash.digest('hex').slice(0, 12)
  entries.set('site.webmanifest', Buffer.from(manifest.replaceAll('BRAND_REV', revision)))
  return { entries, revision }
}

// One file has no server to ask, so it carries the pictures but not the song.
function sources(standalone, brand) {
  const list = Object.entries(art).filter(([key]) => !standalone || key !== 'song')
  const url = (name) =>
    standalone
      ? 'data:' + (name.endsWith('woff2') ? 'font/woff2' : 'image/webp') + ';base64,' + brand.entries.get('assets/' + name).toString('base64')
      : '/assets/' + name + '?v=' + brand.revision
  return JSON.stringify(Object.fromEntries(list.map(([key, name]) => [key, url(name)])))
}

export function render({ standalone = false, client } = {}, brand = artwork()) {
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
      loader: { '.webp': 'dataurl' },
    }).outputFiles[0].text
  const css = transformSync(source('style.css'), {
    loader: 'css',
    minify: true,
    charset: 'utf8',
    legalComments: 'none',
    target: ['safari14', 'firefox90', 'chrome90'],
  }).code
  const inline = (name) => readFileSync('src/toon/' + name).toString('base64')
  const home = brand.entries.get('favicon-32x32.png').toString('base64')
  const html =
    source('page.html')
      .replace('<!-- STYLES -->', () => '<style>' + css.trim() + '</style>')
      .replace('<!-- GAME -->', () => source('body.html').replace(/>\s+</g, '><'))
      .replace('FONT_DATA', () => inline('letters.woff2'))
      .replace('FACE_DATA', () => inline('cheese-face.webp'))
      .replace('ART_DATA', () => sources(standalone, brand))
      .replaceAll('BRAND_REV', brand.revision)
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
  const brand = artwork()
  const result = new Map([['index.html', Buffer.from(render({}, brand))], ...brand.entries])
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
