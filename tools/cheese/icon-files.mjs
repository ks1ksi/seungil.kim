import { tabMark } from './mark.mjs'

// SVG paths are runs of equal-colored pixels. The smaller artwork is used if
// the user agent supplies a small viewport to the embedded SVG.
function paths({ rows }) {
  const shapes = new Map()
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      const color = row[x]
      let end = x + 1
      while (end < row.length && row[end] === color) end++
      if (color)
        shapes.set(
          color,
          (shapes.get(color) || '') + 'M' + x + ' ' + y + 'h' + (end - x) + 'v1h-' + (end - x) + 'z'
        )
      x = end
    }
  })
  return [...shapes].map(([color, path]) => '<path fill="' + color + '" d="' + path + '"/>').join('')
}

export function svgIcon() {
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" shape-rendering="crispEdges">' +
    '<style>#tiny{display:none}@media(max-width:23px){#tiny{display:inline}#main{display:none}}</style>' +
    '<g id="main">' +
    paths(tabMark(32)) +
    '</g><g id="tiny" transform="scale(2)">' +
    paths(tabMark(16)) +
    '</g></svg>\n'
  )
}

// 32-bit DIB plus an AND transparency mask, with rows stored bottom first.
// This also works for consumers that cannot decode PNG inside ICO.
function bitmap(size) {
  const image = tabMark(size)
  const stride = Math.ceil(size / 32) * 4
  const pixels = size * size * 4
  const data = Buffer.alloc(40 + pixels + stride * size)
  data.writeUInt32LE(40, 0)
  data.writeUInt32LE(size, 4)
  data.writeUInt32LE(size * 2, 8)
  data.writeUInt16LE(1, 12)
  data.writeUInt16LE(32, 14)
  data.writeUInt32LE(pixels, 20)
  for (let y = 0; y < size; y++) {
    const row = image.rows[size - y - 1]
    for (let x = 0; x < size; x++) {
      const color = row[x]
      if (color) data.writeUInt32LE(0xff000000 + parseInt(color.slice(1), 16), 40 + (y * size + x) * 4)
      else data[40 + pixels + y * stride + (x >> 3)] |= 128 >> (x & 7)
    }
  }
  return data
}
export function icoFile() {
  const sizes = [16, 32, 48]
  const directory = Buffer.alloc(6 + 16 * sizes.length)
  directory.writeUInt16LE(1, 2)
  directory.writeUInt16LE(sizes.length, 4)
  let offset = directory.length
  const entries = sizes.map((size, i) => {
    const data = bitmap(size)
    const p = 6 + 16 * i
    directory[p] = directory[p + 1] = size
    directory.writeUInt16LE(1, p + 4)
    directory.writeUInt16LE(32, p + 6)
    directory.writeUInt32LE(data.length, p + 8)
    directory.writeUInt32LE(offset, p + 12)
    offset += data.length
    return data
  })
  return Buffer.concat([directory, ...entries])
}
