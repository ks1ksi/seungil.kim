import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Rooftops, BOOST_TIME, STEP, LIGHTS, BONUS_TIME } from '../src/run.mjs'
import { Course, JUMP, DOUBLE, SPRING, strainAt } from '../src/course.mjs'
import { stride } from '../src/cheese.mjs'
import { drive } from './driver.mjs'
import { Cadence } from '../src/cadence.mjs'

function play(seed, seconds, options) {
  const stats = {},
    types = new Set()
  const g = new Rooftops((name, point) => {
    stats[name] = (stats[name] || 0) + 1
    if (name === 'land') {
      types.add(point.section)
      if (point.kind === 'upper') stats.upper = (stats.upper || 0) + 1
    }
  }, seed)
  let peak = 0,
    speed = 1
  for (let i = 0; i < seconds / STEP && g.status !== 'over'; i++) {
    drive(g, options)
    g.step(STEP)
    if (g.pace < speed || g.pace > 2.15) throw new Error('Speed outside envelope')
    speed = g.pace
    peak = Math.max(peak, g.roofs.length)
  }
  return { game: g, stats, types, peak }
}

test('course seed is reproducible and retries pick a different opening', () => {
  const a = new Course(22),
    b = new Course(22)
  for (let i = 0; i < 150; i++) assert.deepEqual(a.next(), b.next())
  const game = new Rooftops()
  for (let i = 0; i < 150; i++) {
    const first = game.course.opener
    game.reset()
    assert.notEqual(first, game.course.opener)
  }
})

test('a missed roof stops the run exactly once until reset', () => {
  let falls = 0
  const g = new Rooftops((name) => {
    if (name === 'fall') falls++
  }, 123)
  g.jump()
  for (let i = 0; i < 500; i++) g.step(STEP)
  assert.equal(g.status, 'over')
  assert.equal(g.cause, 'gap')
  const snapshot = [g.x, g.y, g.time, g.score]
  assert.equal(g.score, 1)
  for (let i = 0; i < 600; i++) {
    g.jump()
    g.step(STEP)
  }
  assert.deepEqual([g.x, g.y, g.time, g.score], snapshot)
  assert.equal(falls, 1)
  g.reset()
  assert.equal(g.status, 'ready')
  assert.equal(g.score, 0)
  assert.equal(g.pace, 1)
  assert.equal(g.magnet, 0)
  g.jump()
  assert.equal(g.status, 'running')
})

test('barriers end a run on contact, or can be cleared on exactly the same map', () => {
  const hit = play(75641872, 13, { avoidBarrier: false }).game
  assert.equal(hit.cause, 'barrier')
  assert.equal(hit.status, 'over')
  const pass = play(75641872, 13, {}).game
  assert.equal(pass.status, 'running')
  assert.ok(pass.x > hit.x)
})

test('pause freezes the world, only two jumps are available before landing', () => {
  const g = new Rooftops(undefined, 85)
  g.jump()
  assert.equal(g.vy, -JUMP)
  for (let i = 0; i < 30; i++) g.step(STEP)
  const snapshot = JSON.stringify(g)
  g.paused = true
  g.jump()
  for (let i = 0; i < 240; i++) g.step(STEP)
  g.paused = false
  assert.equal(JSON.stringify(g), snapshot)
  g.jump()
  assert.equal(g.vy, -DOUBLE)
  g.step(STEP)
  const vy = g.vy
  g.jump()
  assert.equal(g.vy, vy)
  assert.equal(g.jumps, 2)
  assert.ok(g.buffer > 0)
})

test('treat and fish effects award each pickup once and expire in game time', () => {
  const g = new Rooftops(undefined, 1)
  g.jump()
  const food = { kind: 'treat', x: 4, y: -15 }
  g.pickup(food)
  g.pickup(food)
  assert.equal(g.treats, 1)
  assert.equal(g.magnet, BOOST_TIME)
  const fish = { kind: 'fish', x: 4, y: -15 }
  g.pickup(fish)
  g.pickup(fish)
  assert.equal(g.fish, 1)
  assert.equal(g.score, 3)
  const star = { kind: 'star', x: 55, y: -44 }
  g.pickup(star)
  assert.equal(g.score, 4)
  g.magnet = STEP / 2
  g.step(STEP)
  assert.equal(g.magnet, 0)
  g.pickup({ ...star, taken: false })
  assert.equal(g.score, 4)
})

test('six distinct stars give one timed round, pause freezes it and fish cannot refill it', () => {
  const dimmed = []
  const g = new Rooftops((type, n) => {
    if (type === 'dim') dimmed.push(n)
  }, 99)
  g.jump()
  const grab = (kind = 'star') => {
    const item = { x: g.x, y: g.y - 15, kind }
    g.pickup(item)
    g.pickup(item)
  }
  for (let i = 1; i <= LIGHTS; i++) {
    grab()
    assert.equal(g.lights, i)
    assert.equal(g.score, i)
  }
  assert.equal(g.bonus, BONUS_TIME)
  grab()
  grab('fish')
  assert.equal(g.score, LIGHTS + 5)
  assert.equal(g.lights, LIGHTS)
  g.paused = true
  g.step(STEP)
  assert.equal(g.bonus, BONUS_TIME)
  g.paused = false
  const ticks = Math.round(BONUS_TIME / STEP)
  for (let i = 0; i < ticks; i++) {
    drive(g)
    g.step(STEP)
  }
  assert.equal(g.bonus, 0)
  assert.deepEqual(dimmed, [5, 4, 3, 2, 1, 0])
  const score = g.score
  grab()
  assert.equal(g.score, score + 1)
  assert.equal(g.lights, 1)
  g.reset(1)
  assert.equal(g.lights, 0)
  assert.equal(g.bonus, 0)
})

test('both routes converge, including the elevated fish path', () => {
  const top = play(146909255, 11, { upper: true })
  const bottom = play(146909255, 11, { upper: false })
  assert.equal(top.stats.upper, 1)
  assert.equal(bottom.stats.upper, undefined)
  assert.ok(top.game.fish > bottom.game.fish)
  assert.equal(top.game.current.index, bottom.game.current.index)
  assert.equal(top.game.status, 'running')
  assert.equal(bottom.game.status, 'running')
})

test('a tap at the very start of an auto spring cannot steal the launch', () => {
  const g = new Rooftops(undefined, 75641872)
  for (let i = 0; i < 20 / STEP && g.vy >= -JUMP; i++) {
    drive(g)
    g.step(STEP)
  }
  const v = g.vy
  assert.ok(v >= -SPRING && v < -JUMP)
  g.jump()
  assert.equal(g.vy, v)
})

test('30–240 Hz including rounded display times yield the same run', () => {
  const duration = 40
  let reference
  for (const hz of [30, 50, 60, 72, 75, 90, 100, 120, 144, 165, 240]) {
    const g = new Rooftops(undefined, 75641872)
    const timer = new Cadence()
    let draws = 0,
      ticks = 0
    for (let i = 0; i <= hz * duration; i++) {
      if (!timer.update(Math.round((i * 10000) / hz) / 10, true)) continue
      draws++
      for (let s = 0; s < timer.steps; s++) {
        drive(g)
        g.step(STEP)
        ticks++
      }
      assert.ok(Math.abs(timer.remainder) < STEP * 0.501)
    }
    assert.equal(draws, 1 + duration * Math.min(hz, 120))
    assert.equal(ticks, duration / STEP)
    assert.equal(g.status, 'running')
    const end = [g.x, g.y, g.score, g.pace, g.current.index]
    reference ??= end
    assert.deepEqual(end, reference)
    timer.resume()
    assert.ok(timer.update(9900000, true))
    assert.equal(timer.steps, 0)
  }
})

test('the gallop keeps planted toes on a single world pixel', () => {
  for (let n = 0; n < 36; n++) {
    const a = stride(n, false, 0),
      b = stride(n + 1, false, 0)
    for (const side of ['near', 'back'])
      for (const paw of [0, 2]) {
        if (a[side][paw + 1] === 0 && b[side][paw + 1] === 0) assert.equal(a[side][paw], b[side][paw] + 1)
      }
    const h = (p) => p.near[4] + p.near[6]
    assert.ok(Math.abs(h(b) - h(a)) <= 1)
  }
})

test('216 runs across 36 courses tolerate different takeoff timing', () => {
  for (const lead of [6, 10, 14, 18, 22, 27]) {
    for (let i = 0; i < 36; i++) {
      const seed = 7477659 * i + 452
      const { game, stats, types, peak } = play(seed, 180, { lead, upper: i % 2 === 0 })
      assert.equal(
        game.status,
        'running',
        'seed ' + seed + ' lead ' + lead + ' section ' + game.current.section
      )
      assert.equal(types.size, 15) // introductory roofs plus the 14 phrases
      assert.ok(game.pace > 2.14)
      assert.ok(game.current.index > 150)
      assert.ok(peak <= 14)
      assert.equal(game.score, stats.collect + 2 * stats.pair + 3 * stats.fish)
      assert.ok(stats.spring && stats.double && stats.treat)
    }
  }
})

test('a run opens gently, then stops forgiving a jump taken far too early', () => {
  assert.equal(strainAt(900), 0)
  assert.equal(strainAt(6500), 1)
  for (let i = 0; i < 36; i++) {
    const { game } = play(7477659 * i + 452, 180, { lead: 36 })
    assert.equal(game.cause, 'gap')
    assert.ok(game.time > 5, 'seed ' + i + ' ended at ' + game.time)
  }
})
