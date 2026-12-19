import { buildSync, transformSync } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync } from 'node:zlib'
import { resolve } from 'node:path'

const source = (name) => readFileSync('src/' + name, 'utf8').trim()
const icons = ['assets/cheese.png', 'assets/cheese-touch.png', 'assets/rooftops.png']

export function render({ standalone = false } = {}) {
  const js = buildSync({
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
  const html =
    source('page.html')
      .replace('<!-- STYLES -->', () => '<style>' + css.trim() + '</style>')
      .replace('<!-- GAME -->', () => source('body.html').replace(/>\s+</g, '><'))
      .replace('WORDMARK_DATA', () => wordmark)
      .replace('<!-- CODE -->', () => '<script>' + js.trim() + '</script>') + '\n'
  if (standalone) return html.replace(/^ *<link rel="(?:apple-touch-)?icon".*\n/gm, '')
  return html
}

export function files() {
  const result = new Map([['index.html', Buffer.from(render())]])
  for (const file of ['robots.txt', 'sitemap.xml', '_headers', ...icons])
    result.set(file, readFileSync('static/' + file))
  return result
}

if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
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
