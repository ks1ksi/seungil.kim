// Developer tool and offline design gallery. It is never copied to dist.
import { build } from 'esbuild'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { render } from './build.mjs'

export async function bundle(contents) {
  const result = await build({
    stdin: { contents, resolveDir: process.cwd() },
    bundle: true,
    write: false,
    minify: true,
    charset: 'utf8',
    target: 'es2020',
    loader: { '.css': 'text' },
    plugins: [
      {
        name: 'preview-portraits',
        setup(builder) {
          builder.onResolve({ filter: /^\.\/face\.mjs$/ }, (args) => {
            if (args.importer === resolve('src/cheese.mjs')) return { path: resolve('tools/cheese/rig.mjs') }
          })
          builder.onResolve({ filter: /^\.\/toon\/scene\.mjs$/ }, () => ({ path: resolve('tools/cheese/stage.mjs') }))
        },
      },
    ],
  })
  return result.outputFiles[0].text
}

export async function studio() {
  const game = await bundle(`
    import {mount} from './src/main.mjs'
    import {wear} from './tools/cheese/rig.mjs'
    const {model,flower}=window.cheesePreview
    wear(model)
    mount({outfit:flower?'flower':'plaid',onBest(){},onOutfit(){}})
  `)
  const standalone = render({ standalone: true, client: 'window.cheesePreview=__PREVIEW_OPTIONS__;' + game })
  const source = await bundle('import "./tools/cheese/studio.mjs"')
  const read = (name) => readFileSync('tools/cheese/' + name, 'utf8')
  return read('studio.html')
    .replace('/* STYLE */', () => read('studio.css'))
    .replace('TAB_ICON', () => readFileSync('tools/cheese/published/favicon-32x32.png').toString('base64'))
    .replace('GAME_TEMPLATE', () => JSON.stringify(standalone).replaceAll('<', '\\u003c'))
    .replace('/* STUDIO */', () => source)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = process.argv[2] || 'cheese-studio.html'
  const html = await studio()
  writeFileSync(file, html)
  console.log('Built', file, Buffer.byteLength(html), 'bytes.')
}
