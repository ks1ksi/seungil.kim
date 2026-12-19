// Input policy for repeatable tests. Only calls jump(), never moves the cat.
export function drive(game, { lead = 22, upper = true, avoidBarrier = true, secondAt = 0 } = {}) {
  const r = game.current
  if (game.status === 'ready') return game.jump()
  if (game.ground) {
    if (r.kind === 'upper') return
    const toBarrier = r.barrier - game.x
    if (avoidBarrier && toBarrier > 5 && toBarrier <= 46 * game.pace ** 0.28) game.jump()
    else if (!r.pad && r.end - game.x <= lead) game.jump()
  } else if ((r.wide || (upper && r.fork)) && game.jumps === 1 && game.vy >= secondAt) {
    game.jump()
  }
}
