import { colors, portrait, CX, CHIN } from './portrait.mjs'

export const BRAND = 'A01'

// At tab size every pixel matters. Preserve the pink ears, three tabby stripes,
// the two catchlights and a tiny ivory muzzle on both light and dark chrome.
const mini = [
  '................',
  '..##........##..',
  '.#tt#......#tt#.',
  '.#tpt######tpt#.',
  '.#tfpbhtthbpft#.',
  '.#hhtbhbbhbthh#.',
  '.#hhhhhaahhhhh#.',
  '#bbhkkhhhhkkhbb#',
  '#ahxkkhhhhxkkha#',
  '#hhkkkhhhhkkkhh#',
  '#bppulcwwcluppb#',
  '#thcwwwnnwwwcht#',
  '.#acwdwddwdwca#.',
  '..##scdwwdcs##..',
  '....########....',
  '................',
]
export function tabMark(size, id = BRAND, options = {}) {
  if (size === 16 && id === BRAND && !Object.keys(options).length) {
    const palette = colors()
    return { w: size, h: size, rows: mini.map((row) => [...row].map((key) => palette[key] || null)) }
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
