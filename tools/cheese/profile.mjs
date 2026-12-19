import { spec } from './catalog.mjs'
import { colors } from './portrait.mjs'
import { rect, stamp } from '../../src/pixels.mjs'

// A real profile needs one eye, a projecting muzzle and a far ear that
// tucks behind the forehead. Draw these on their own grid for the gallop.
const nearEar = {
  pointed: [
    '.##......',
    '.#t##....',
    '.#ttt##..',
    '.#tffth#.',
    '.#tpppth#',
    '.#hpppahh',
    '..#hpaahh',
    '..#ahahhh',
    '...#hhhhh',
  ],
  soft: ['..###....', '.#ttt##..', '.#tffth#.', '.#tfppth#', '.#hpppahh', '..#hpaahh', '...#ahahh'],
  folded: ['....####.', '..##ttth#', '.#tffppth', '#tfppaahh', '.##aahhhh', '...#bhhhh'],
  flat: ['###......', '#tt####..', '.#tttth##', '..#fpppth', '...#hpbah', '....#ahah', '.....#ahh'],
}
const profile = [
  '.......########.......',
  '.....##ttttttth##.....',
  '....#thhhhhhbttht#....',
  '...#ahhhhhtthbthht#...',
  '..#ahhhhhhhtthhhhhh#..',
  '.#ahhhhhhhhhhhhhhhht#.',
  '.#bahhhhhhhhhhhhhhht#.',
  '#baabbahhhhhhhhhhhht#.',
  '#aahhaahhhhhhhhhhhhth#',
  '#bbbahhhhhhhhhhhhhhtah#',
  '#ahhaahhhhhhhhcccwwppn#',
  '.#ahhhhhhhcccwwwwwcwn#.',
  '..#ahhhhccwwwwwwwwdd#..',
  '...#ahccwwwwwwwwddw#...',
  '....##scwwwwwwwwws#....',
  '......###sssssss##.....',
  '.........#######.......',
]
export function drawProfile(c, model, blink, happy, tilt) {
  const { cut, look } = spec(model.id)
  const ink = colors(model.tone || cut.coat)
  const tiny = cut.key === 'I'
  const fluffy = cut.tuft === 2 || cut.tuft === 4
  const broad = cut.gap >= 6
  const left = tiny ? 3 : broad ? 0 : 1
  const lean = tilt > 0 || cut.ear === 'flat'
  const kind = lean
    ? 'flat'
    : cut.other
      ? 'folded'
      : ['puff', 'soft', 'step', 'tiny', 'baby'].includes(cut.ear)
        ? 'soft'
        : 'pointed'
  const near = nearEar[kind]
  const far = lean
    ? ['###.....', '#tt###..', '.#hhht#.', '..#hab#.', '...#ab#.']
    : ['.....##.', '....#ht#', '...#thb#', '..#thhb#', '.#hhah#.', '.#hab##.']
  stamp(c, far, 10, lean ? 1 : kind === 'soft' ? 2 : 0, ink)
  // Shorten the back of the skull, keeping the nose and chin anchored.
  profile.forEach((row, y) => {
    const end = row.indexOf('#')
    const shift = Math.min(left, Math.max(0, 8 - end))
    const body = row.slice(0, 8) + row.slice(8 + shift)
    stamp(c, [body], shift, 5 + y, ink)
  })
  if (lean) rect(c, 13, 5, 2, 1, ink.a)
  else if (kind !== 'soft') rect(c, 12, 5, 3, 1, ink.h)
  stamp(c, near, (lean ? -1 : 1) + left, 9 - near.length, ink)
  if (!tiny) stamp(c, ['hbth', 'haah'], 10, 6, ink)
  if (cut.tuft === 1 || cut.tuft === 3) stamp(c, ['##..', '#t##', '.#ht', '..hh'], 9, 2, ink)
  if (fluffy) stamp(c, ['##..', '#thh', '.#ah', '##hh', '#hhc', '.#ac', '..#c'], 0, 12, ink)
  if (cut.brow === 'fine' || cut.brow === 'classic') stamp(c, ['bha', 'tbh', 'htb'], 11, 6, ink)
  const eye = happy ? ['.kkk.', 'k...k'] : blink ? ['k...k', '.kkk.'] : look.eye
  const eyeY = 12 + (look.dy || 0) + (model.eyeY || 0)
  const eyeX = 15 - (model.gap || 0)
  if (look.blush || happy) rect(c, eyeX - 4, eyeY + 2, 4, 1, ink.p)
  stamp(c, eye, eyeX - Math.floor(eye[0].length / 2), eyeY - Math.floor(eye.length / 2), ink)
  if (cut.lines) {
    rect(c, 5 + left, 16, 6, 1, ink.c)
    if (cut.lines === 2) rect(c, 6 + left, 18, 4, 1, ink.s)
  }
  if (look.mouth === 'blep' || happy) stamp(c, ['.pp#', '..m#'], 18, 17, ink)
}
