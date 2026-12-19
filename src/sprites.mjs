import { rect, stamp, halo, shine } from './pixels.mjs'

const star = [
  '.......##.......',
  '......#ww#......',
  '......#wl#......',
  '.....#wwlg#.....',
  '.....#wllg#.....',
  '.####wlllg####..',
  '#wwwwllggggggg#.',
  '#wllgggggggggo#.',
  '.#llggggggggo#..',
  '..#lgggggggo#...',
  '...#ggggggo#....',
  '...#ggggggo#....',
  '..#lgggggggo#...',
  '..#gggo#oggo#...',
  '..#go##.##oo#...',
  '..###.....###...',
]
export function starIcon(c, x, y) {
  stamp(c, star, x - 7, y - 8, { '#': '#5c2950', w: '#fffef1', l: '#fff9a4', g: '#ffcb41', o: '#f48a32' })
}
export function paintStar(c, x, y, t) {
  y += Math.round(Math.sin(t * 3.3) * 2)
  const a = Math.sin(t * 4) * 0.07
  halo(c, x, y, 18, '#ffab24', 0.63 + a)
  starIcon(c, x, y)
  const spin = t * 1.75
  const dx = Math.cos(spin) * 11,
    dy = Math.sin(spin) * 10
  shine(c, x + dx, y + dy, Math.sin(t * 6) > 0 ? 2 : 1)
  rect(c, x - dx, y - dy, 2, 1, '#fff98b')
}

export function drawHeart(c, x, y) {
  stamp(c, ['.##.##.', '#######', '#w#####', '.#####.', '..###..', '...#...'], x - 3, y - 3, {
    '#': '#ff6281',
    w: '#ffefdd',
  })
}

const tube = [
  '......##########',
  '......#ywwwwwwy#',
  '......#rrrrrrr#.',
  '.....#drrrrrrr#.',
  '.....#drwwwwrr#.',
  '.....#dwwwwwwr#.',
  '....#dwwpwpww#..',
  '....#dwppppww#..',
  '....#dwwppwww#..',
  '...#wrwwwwww#...',
  '...#rdrrrrrr#...',
  '...#rrrrrrrd#...',
  '..#drwwwwwr#....',
  '..#drrrrrrr#....',
  '..#drryyyrr#....',
  '.#drrryrrr#.....',
  '.#drrrrrrr#.....',
  '.#wwwyyyyw#.....',
  '#rrrdrrdr#......',
  '##########......',
]
const fish = [
  '........#####.......',
  '.......#cccca#......',
  '......#aabbba###..##',
  '....##abccccaadd##ca',
  '..##acccccccccabccca',
  '.#accbcccccwwwwa##aa',
  '#accbbbbccwwwwwbb#.#',
  '#acccbbccwwwwwwaba#.',
  '#acccbbccwwwwwwbb#.#',
  '.#accccccwwwwww##aaa',
  '..##awwwwwwww##..##a',
  '....#########.......',
]
export function drawSnack(c, snack, x, y, t) {
  y += Math.round(Math.sin(4 * t) * 2)
  const meat = snack === 'treat'
  halo(c, x, y, 21, meat ? '#ff438e' : '#ffc34e', 0.76)
  if (meat) {
    stamp(c, tube, x - 8, y - 10, {
      '#': '#401642',
      d: '#a21543',
      r: '#ff354c',
      p: '#ff7d26',
      w: '#fffade',
      y: '#ffce3b',
    })
    drawHeart(c, x + 4, y - 15 - Math.round(Math.cos(3 * t) * 1.5))
  } else {
    stamp(c, fish, x - 10, y - 6, {
      '#': '#4c214a',
      a: '#e88730',
      c: '#ffcb56',
      w: '#fff2aa',
      b: '#ed932a',
      d: '#f09d31',
    })
    rect(c, x - 6, y - 1, 2, 2, '#602b42')
    rect(c, x - 6, y - 1, 1, 1, '#fffcd8')
    rect(c, x - 1, y, 3, 2, '#dc7329')
  }
  shine(c, x - 11, y + Math.round(Math.sin(t * 4) * 6), 2)
  rect(c, x + 9, y + Math.round(Math.cos(t * 5) * 6), 2, 1, '#fff8b8')
}
