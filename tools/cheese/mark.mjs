import { portrait, CX, CHIN } from './portrait.mjs'
import { HERO, coat, tabby, CX as center } from './tabby.mjs'

export const BRAND = HERO

// At tab size every pixel matters. Preserve the pink ears, fine tabby stripes,
// the two catchlights and a tiny ivory muzzle on both light and dark chrome.
const mini = [
  '................',
  '.##..........##.',
  '.#h#........#h#.',
  '.#hp########ph#.',
  '.#hhrhhrrhhrhh#.',
  '.#hhrhhrrhhrhh#.',
  '#ahhtttttttthha#',
  '#ahxkkhcchxkkha#',
  '#ahkkkhcchkkkha#',
  '#rhkkkhcchkkkhr#',
  '#ahkikcwwckikha#',
  '.#fpcwwnnwwcpf#.',
  '.#hwwwwddwwwwh#.',
  '..##wwwwwwww##..',
  '....########....',
  '................',
]
// The 32px mark is drawn from the centre to the right edge. Sampling a
// 43px-wide portrait directly can lose an outline or a catchlight.
const standard = [
  '',
  '',
  '..........###',
  '.........#hh#',
  '........#hph#',
  '.......#hpph#',
  '#######hhpph#',
  'rhhrrhhhhpha#',
  'rhhrrhhhhhha#',
  'rhhrrhhhhhhha#',
  'rhhhrttthhhha#',
  'rtttttttthhha#',
  'ttttttttthhhha#',
  'ctthkkkkhhhhha#',
  'ctxkkkkkkhhrra#',
  'ccxkkkkkkhhhha#',
  'cchkkkkkkhhhha#',
  'cchkkkkkkhhrra#',
  'cchkiiiikhhhaa#',
  'wccciqqicffhaa#',
  'nwwwwwwwffpfa#',
  'nwwwwwwwwffa#ccc',
  'dwwwwwwwwwha#',
  'wdwwdwwwwha#cccc',
  'wwddwwwwwa#',
  'wwwwwwwss#',
  'wwwwwss##',
  '#######',
  '',
  '',
  '',
  '',
].map((half) => {
  const row = half.replace('x', 'h').padEnd(16, '.')
  return [...row].reverse().join('') + row
})
// Both catchlights sit on the left, as they do in the game.
for (const y of [14, 15]) standard[y] = standard[y].replace(/kkkkkk/g, 'kxxkkk')

export function tabMark(size, id = BRAND, options = {}) {
  if (id === BRAND) {
    if (size === 16 || size === 32)
      return {
        w: size,
        h: size,
        rows: (size === 16 ? mini : standard).map((row) => [...row].map((key) => coat[key] || null)),
      }
    // Preserve the centre of the nose on small icon grids.
    const { rows } = tabby()
    const map = (n) => Math.round(((n - size / 2) * 48) / size)
    const pixels = Array.from({ length: size }, (_, y) =>
      Array.from({ length: size }, (_, x) => rows[map(y) + 22]?.[center + map(x)] ?? null)
    )
    return { w: size, h: size, rows: pixels }
  }
  const src = portrait(id, options)
  // Center on an actual pixel at 32px so the nose and forehead remain symmetric.
  const scale = size / 32
  const sample = (i, origin) => origin + Math.floor((i + 0.5) / scale) - 16
  const rows = Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => src.rows[sample(y, CHIN - 12)]?.[sample(x, CX)] ?? null)
  )
  return { w: size, h: size, rows }
}
