// How often a special move comes and who beats the fish thief, at three levels
// of skill. Change the numbers in src/run.mjs and run it again:
// npm run balance -- [runs]. The players are assumptions, not measured people.
import { Rooftops, STEP, LIGHTS, BONUS_TIME, BOSS } from '../src/run.mjs'

// When a jump comes, in seconds before the edge: the mean and its spread.
// A slip is a jump that comes too late. Forks are taken by those who can.
const players = {
  novice: { mean: 0.11, spread: 0.055, slip: 0.075, late: 0.13, fork: 0.35 },
  usual: { mean: 0.1, spread: 0.038, slip: 0.026, late: 0.12, fork: 0.6 },
  expert: { mean: 0.065, spread: 0.022, slip: 0.006, late: 0.11, fork: 0.85 },
}
function dice(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function play(player, seed) {
  const random = dice(seed * 7919 + 13)
  const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random())
  const seen = { specials: [], met: 0, won: 0, double: 0 }
  const game = new Rooftops((name) => {
    if (name === 'collect' && game.bonus) seen.specials.push(game.time)
    if (name === 'boss') seen.met++
    if (name === 'rescue') seen.won++
  }, seed)
  game.jump()
  let roof, lead, second, fork
  while (game.status !== 'over' && game.time < 180) {
    const r = game.current
    if (game.ground && r !== roof) {
      roof = r
      const slip = random() < player.slip * (1 + game.time / 60)
      lead = slip ? player.spread * normal() - player.late : player.mean + player.spread * normal()
      second = player.spread * normal() * 120
      fork = random() < player.fork
    }
    if (game.ground) {
      const barrier = r.barrier - game.x
      if (r.kind === 'upper') {
        // The long roof of a fork ends by itself.
      } else if (barrier > 5 && barrier <= 46 * game.pace ** 0.28 + (lead - player.mean) * game.speed) game.jump()
      else if (!r.pad && r.end - game.x <= lead * game.speed) game.jump()
    } else if ((r.wide || (fork && r.fork)) && game.jumps === 1 && game.vy >= second) game.jump()
    if (game.bonus) seen.double += STEP
    game.step(STEP)
  }
  return { ...seen, time: game.time, score: game.score }
}
const median = (list) => list.sort((a, b) => a - b)[list.length >> 1] ?? NaN
const runs = Number(process.argv[2]) || 1000
console.log(`${LIGHTS} stars, ${BONUS_TIME} s of double points, thief ${BOSS.hp} HP, special ${BOSS.row}`)
for (const [name, player] of Object.entries(players)) {
  const all = Array.from({ length: runs }, (_, i) => play(player, i + 1))
  const sum = (f) => all.reduce((total, run) => total + Number(f(run)), 0)
  console.log(name.padEnd(7), {
    'run (s)': +median(all.map((r) => r.time)).toFixed(1),
    score: median(all.map((r) => r.score)),
    'first special (s)': +median(all.flatMap((r) => r.specials.slice(0, 1))).toFixed(1),
    'then every (s)': +median(all.flatMap((r) => r.specials.slice(1).map((t, i) => t - r.specials[i]))).toFixed(1),
    'runs with a special (%)': Math.round((100 * sum((r) => r.specials.length > 0)) / runs),
    'time at double points (%)': Math.round((100 * sum((r) => r.double)) / sum((r) => r.time)),
    'thieves beaten (%)': Math.round((100 * sum((r) => r.won)) / sum((r) => r.met)),
  })
}
