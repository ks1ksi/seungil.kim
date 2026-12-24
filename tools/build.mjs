import { buildSync, transformSync } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync } from 'node:zlib'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'

const source = (name) => readFileSync('src/' + name, 'utf8').trim()
const icons = [
  'favicon.ico',
  'favicon-16x16.png',
  'favicon-32x32.png',
  'assets/cheese.png',
  'assets/cheese-touch.png',
  'assets/rooftops.png',
  'assets/cheese-192.png',
  'assets/cheese-512.png',
  'assets/cheese-maskable.png',
]
// Cheese on the link page: a still picture, then what makes it move.
const cat = { still: 'cheese-sits.webp', moves: 'cheese-moves.webp', looks: 'cheese-looks.webp', treats: 'cheese-treats.webp', meow: 'cheese-meow.mp3', purr: 'cheese-purr.mp3', eats: 'cheese-eats.mp3' }
const gameFile = 'cheese-rush.js'
const liveFile = 'cheese-live.js'
const careFile = 'cheese-care.js'
// Loaded by the game itself.
const art = {
  plaid: 'cheese-plaid.webp',
  flower: 'cheese-flower.webp',
  props: 'props.webp',
  'cut-plaid': 'cut-plaid.webp',
  'cut-flower': 'cut-flower.webp',
  letters: 'letters-ko.woff2',
  song: 'rooftop-rush.mp3',
}

// While a deployment spreads, a server that is still old can answer a new
// address with an old file. Browsers must not keep that for long, so _headers
// lets them ask again after ten minutes. Files were once kept for a year, and
// the prefix gives everyone new addresses in place of those.
const stamp = (data) => createHash('sha256').update('2').update(data).digest('hex').slice(0, 12)

function artwork() {
  const loaded = [...Object.values(cat), ...Object.values(art)].map((name) => 'assets/' + name)
  const entries = new Map([...icons, ...loaded].map((name) => [name, readFileSync('static/' + name)]))
  entries.set('apple-touch-icon.png', entries.get('assets/cheese-touch.png'))
  const manifest = readFileSync('static/site.webmanifest', 'utf8')
  const hash = createHash('sha256').update(manifest)
  for (const name of icons) hash.update(entries.get(name))
  const revision = hash.digest('hex').slice(0, 12)
  entries.set('site.webmanifest', Buffer.from(manifest.replaceAll('BRAND_REV', revision)))
  // Each picture has its own version, so that a new icon does not send every
  // visitor back for a cat that has not changed.
  const version = (name) => stamp(entries.get('assets/' + name))
  return { entries, revision, version }
}

// One file has no server to ask, so it carries the pictures but not the song.
function sources(standalone, brand) {
  const list = Object.entries({ ...art, meow: cat.meow }).filter(([key]) => !standalone || key !== 'song')
  const url = (name) =>
    standalone
      ? 'data:' + (name.endsWith('woff2') ? 'font/woff2' : 'image/webp') + ';base64,' + brand.entries.get('assets/' + name).toString('base64')
      : '/assets/' + name + '?v=' + brand.version(name)
  const pictures = Object.fromEntries(list.map(([key, name]) => [key, url(name)]))
  return JSON.stringify(standalone ? pictures : { ...pictures, live: '/' + scriptUrl(liveFile, liveScript()) })
}

const bundle = (entry, define) =>
  buildSync({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: 'iife',
    charset: 'utf8',
    minify: true,
    target: 'es2020',
    legalComments: 'none',
    loader: { '.webp': 'dataurl', '.frag': 'text', '.css': 'text' },
    define,
  }).outputFiles[0].text.trim()
const styles = (name) =>
  transformSync(source(name), {
    loader: 'css',
    minify: true,
    charset: 'utf8',
    legalComments: 'none',
    target: ['safari14', 'firefox90', 'chrome90'],
  }).code.trim()
const inline = (name) => readFileSync('src/' + name).toString('base64')

const gameMarkup = (standalone, brand) =>
  source('body.html')
    .replace(/>\s+</g, '><')
    .replace('ART_DATA', () => sources(standalone, brand))
const gameStyles = () => styles('style.css').replace('FONT_DATA', () => inline('toon/letters.woff2'))

// The game travels in one script. The link page asks for it when needed.
function gameScript(standalone, brand) {
  return bundle('src/game.mjs', {
    GAME_CSS: JSON.stringify(gameStyles()),
    GAME_HTML: JSON.stringify(gameMarkup(standalone, brand)),
  })
}

const scriptUrl = (name, code) => 'assets/' + name + '?v=' + stamp(code)
// Shaders travel as text. Comments and spare spaces stay here.
function liveScript() {
  const tidy = (code) =>
    code
      .replace(/\/\/.*$/gm, '')
      .replace(/^\s+/gm, '')
      .replace(/\n(?!#)/g, (gap, at, all) => (all.lastIndexOf('#', at) > all.lastIndexOf('\n', at - 1) ? gap : ''))
  return bundle('src/live.mjs').replace(/`#version[^`]*`|"#version(?:[^"\\]|\\.)*"/g, (text) => {
    const code = text[0] === '`' ? text.slice(1, -1) : JSON.parse(text)
    return JSON.stringify(tidy(code))
  })
}

function page(brand, body, css, js, standalone) {
  const html =
    source('page.html')
      .replace('<!-- STYLES -->', () => '<style>' + css + '</style>')
      .replace('<!-- PAGE -->', () => body)
      .replaceAll('BRAND_REV', brand.revision)
      .replace('<!-- CODE -->', () => '<script>' + js.trim() + '</script>') + '\n'
  if (!standalone) return html
  const icon = brand.entries.get('favicon-32x32.png').toString('base64')
  return html
    .replace(/^ *<link rel="(?:(?:apple-touch-)?icon|manifest)".*\n/gm, '')
    .replace('</head>', '<link rel="icon" type="image/png" href="data:image/png;base64,' + icon + '">\n</head>')
}

export function render({ standalone = false, client } = {}, brand = artwork()) {
  // The cat studio previews its own cats in the game alone.
  if (client)
    return page(brand, gameMarkup(standalone, brand), 'html,body{margin:0;background:#10102a}' + gameStyles(), client, standalone)
  const game = gameScript(standalone, brand)
  const script = (name, code) =>
    standalone ? 'data:text/javascript;base64,' + Buffer.from(code).toString('base64') : scriptUrl(name, code)
  const url = (name) =>
    standalone
      ? 'data:image/webp;base64,' + brand.entries.get('assets/' + name).toString('base64')
      : 'assets/' + name + '?v=' + brand.version(name)
  const links = {
    moves: url(cat.moves),
    looks: url(cat.looks),
    treats: url(cat.treats),
    meow: url(cat.meow),
    purr: url(cat.purr),
    eats: url(cat.eats),
    live: script(liveFile, liveScript()),
    care: script(careFile, bundle('src/home/care.mjs')),
    game: script(gameFile, game),
  }
  const arrow = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13L13 3M5 3h8v8"/></svg>'
  const body = source('home/home.html')
    .replace(/>\s+</g, (gap) => (gap.includes('\n') ? '><' : '> <'))
    .replaceAll('ARROW', arrow)
    .replace('CAT_URL', () => url(cat.still))
    .replace('PAGE_FILES', () => JSON.stringify(links))
  const css = styles('home/home.css')
    .replace('NAME_FONT', () => inline('home/name.woff2'))
    .replace('LABEL_FONT', () => inline('home/label.woff2'))
    .replace('TEXT_FONT', () => inline('home/text.woff2'))
  return page(brand, body, css, bundle('src/home/home.mjs'), standalone)
}

export function files() {
  const brand = artwork()
  const result = new Map([['index.html', Buffer.from(render({}, brand))], ...brand.entries])
  result.set('assets/' + liveFile, Buffer.from(liveScript()))
  result.set('assets/' + careFile, Buffer.from(bundle('src/home/care.mjs')))
  result.set('assets/' + gameFile, Buffer.from(gameScript(false, brand)))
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
