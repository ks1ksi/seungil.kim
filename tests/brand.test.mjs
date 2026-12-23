import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { icoFile, svgIcon } from '../tools/cheese/icon-files.mjs'
import { ids, picks } from '../tools/cheese/catalog.mjs'
import { portrait, CHIN, CX } from '../tools/cheese/portrait.mjs'
import { tabMark, BRAND } from '../tools/cheese/mark.mjs'
import { tabby, coat, UNIT, EYE } from '../tools/cheese/tabby.mjs'

import atlas from '../src/face-atlas.mjs'

const asset = (file) => readFileSync('dist/' + file)

test('the browser, homescreen and sharing artwork are complete and versioned together', () => {
  const html = asset('index.html').toString()
  assert.equal(atlas.id, BRAND)
  assert.doesNotMatch(html, /cheesePreview|cheese-studio|__PREVIEW_OPTIONS__|찹쌀볼/)
  const revision = html.match(/rooftops\.png\?v=([a-f0-9]{12})/)[1]
  const links = [
    ...html.matchAll(/<link rel="(icon|apple-touch-icon|manifest)" [^>]*?href="\/([^"?]+)\?v=([^"]+)">/g),
  ]
  assert.equal(links.length, 6)
  // One file per size. Listing a size twice made Chromium download both.
  const sizes = [...html.matchAll(/<link rel="icon" [^>]*?sizes="([^"]+)"/g)].flatMap((match) =>
    match[1].split(' ')
  )
  assert.deepEqual(sizes.sort(), ['16x16', '32x32', '48x48', '96x96'])
  for (const [, role, path, rev] of links) {
    assert.ok(asset(path).length, role + ' ' + path)
    assert.equal(rev, revision)
  }
  const manifest = JSON.parse(asset('site.webmanifest'))
  assert.deepEqual(
    manifest.icons.map((i) => [i.sizes, i.purpose]),
    [
      ['192x192', 'any'],
      ['512x512', 'any'],
      ['512x512', 'maskable'],
    ]
  )
  assert.equal(manifest.start_url, '/')
  for (const icon of manifest.icons) {
    const [file, rev] = icon.src.slice(1).split('?v=')
    const png = asset(file)
    assert.equal(icon.type, 'image/png')
    assert.equal(rev, revision)
    assert.equal(icon.sizes, png.readUInt32BE(16) + 'x' + png.readUInt32BE(20))
  }
  assert.ok(asset('apple-touch-icon.png').equals(asset('assets/cheese-touch.png')))
  for (const size of [16, 32]) {
    const png = asset('favicon-' + size + 'x' + size + '.png')
    assert.equal(png.readUInt32BE(16), size)
    assert.equal(png.readUInt32BE(20), size)
  }
})

test('the tab icon file holds three PNG sizes', () => {
  const ico = asset('favicon.ico')
  assert.equal(ico.readUInt16LE(2), 1)
  assert.equal(ico.readUInt16LE(4), 3)
  for (const [i, size] of [16, 32, 48].entries()) {
    const p = 6 + i * 16
    const png = ico.subarray(ico.readUInt32LE(p + 12)).subarray(0, ico.readUInt32LE(p + 8))
    assert.equal(ico[p], size)
    assert.equal(png.toString('ascii', 1, 4), 'PNG')
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [size, size])
  }
})

test('all three pixel ICO entries decode to the intended sprite, including the bottom-up alpha mask', () => {
  const ico = readFileSync('tools/cheese/published/favicon.ico')
  assert.ok(ico.equals(icoFile()))
  assert.equal(readFileSync('tools/cheese/published/favicon.svg').toString(), svgIcon())
  assert.equal(ico.readUInt16LE(2), 1)
  assert.equal(ico.readUInt16LE(4), 3)
  let offset = 54
  for (const [i, size] of [16, 32, 48].entries()) {
    const p = 6 + i * 16
    assert.equal(ico[p], size)
    assert.equal(ico[p + 1], size)
    assert.equal(ico.readUInt32LE(p + 12), offset)
    const data = ico.subarray(offset)
    assert.equal(data.readUInt32LE(4), size)
    assert.equal(data.readUInt32LE(8), 2 * size)
    assert.equal(data.readUInt16LE(14), 32)
    const { rows } = tabMark(size)
    for (let y = 0; y < size; y++) {
      assert.equal(rows[y].length, size)
      for (let x = 0; x < size; x++) {
        const i = size - y - 1
        const color = rows[y][x]
        const argb = data.readUInt32LE(40 + 4 * (i * size + x))
        assert.equal(argb, color ? parseInt('ff' + color.slice(1), 16) : 0)
        const mask = data[40 + 4 * size * size + i * Math.ceil(size / 32) * 4 + (x >> 3)]
        assert.equal(Boolean(mask & (128 >> x % 8)), !color)
      }
    }
    offset += ico.readUInt32LE(p + 8)
  }
  assert.equal(offset, ico.length)
})

test('Cheese keeps a small head and a fixed jaw through the ear cycle', () => {
  const still = tabby()
  const widths = still.rows.map((row) => {
    const ink = (c) => c === coat['#']
    const first = row.findIndex(ink)
    return first < 0 ? 0 : row.findLastIndex(ink) - first + 1
  })
  assert.ok(Math.max(...widths) / UNIT <= 22)
  for (const ear of [1, 2]) assert.deepEqual(tabby('front', ear).rows.slice(EYE + 1), still.rows.slice(EYE + 1))
  assert.equal(new Set(atlas.frames.map((f) => f.join(','))).size, 15)
  for (const size of [16, 32, 48, 96]) {
    const { rows } = tabMark(size)
    assert.equal(rows.length, size)
    assert.ok(rows.every((row) => row.length === size))
  }
})

test('the same round eyes and glints survive every turn and close cleanly', () => {
  // Compare the near eye and the inside of the narrower far eye.
  const eye = (rows, x) => Array.from({ length: 6 }, (_, y) => rows[EYE + 1 + y].slice(x + 1, x + 7))
  const near = eye(tabby().rows, atlas.cx - 13)
  assert.deepEqual(near[1].slice(0, 2), [coat.x, coat.x])
  assert.equal(near[4][4], coat.x)
  assert.deepEqual(eye(tabby().rows, atlas.cx + 6), near)
  for (const mode of ['front', 'side', 'air']) {
    const { rows } = tabby(mode)
    assert.deepEqual(eye(rows, atlas.cx - (mode === 'front' ? 13 : 7)), near)
    if (mode !== 'front') assert.equal(rows[EYE + 3][atlas.cx + 11], coat.x)
    for (const mood of ['blink', 'smile']) {
      assert.ok(!tabby(mode, 0, mood).rows.flat().includes(coat.x))
    }
  }
  for (const [size, glint] of [
    [16, 1],
    [32, 4],
  ]) {
    const { rows } = tabMark(size)
    const sparkle = rows.flatMap((row) => row.flatMap((c, x) => (c === coat.x ? [x] : [])))
    assert.equal(sparkle.length, glint * 2)
    assert.equal(sparkle.filter((x) => x < size / 2).length, glint)
  }
})

test('all 192 portraits are unique, stay anchored at the chin and have no detached pixels', () => {
  assert.equal(ids.length, 192)
  assert.equal(new Set(picks.map((id) => id[0])).size, 16)
  const front = new Set()
  for (const id of ids) {
    for (const key of ['gap', 'eyeY', 'noseY']) {
      const edits = new Set([-1, 0, 1].map((delta) => JSON.stringify(portrait(id, { [key]: delta }))))
      assert.equal(edits.size, 3, id + ' ' + key)
    }
    for (const options of [
      {},
      { turn: true },
      { ear: 2 },
      { turn: true, ear: 1 },
      { blink: true },
      { happy: true },
    ]) {
      const { w, h, rows } = portrait(id, options)
      if (!Object.keys(options).length) front.add(JSON.stringify(rows))
      const pixels = new Set()
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const pixel = rows[y][x]
          if (pixel === null) continue
          assert.match(pixel, /^#[0-9a-f]{6}$/)
          assert.ok(x > 0 && x < w - 1 && y < h - 1, id + ' clips')
          pixels.add(y * w + x)
        }
      const chin = CHIN * w + CX
      assert.ok(pixels.has(chin), id)
      const stack = [chin]
      while (stack.length) {
        const i = stack.pop()
        if (pixels.delete(i))
          for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) if (dx || dy) stack.push(i + dx + dy * w)
      }
      assert.equal(pixels.size, 0, id + ' ' + JSON.stringify(options))
    }
  }
  assert.equal(front.size, 192)
})
