import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSong, BAR } from '../src/song.mjs'

const RATE = 44100
// Just enough of an audio context to follow what is played when.
function stage() {
  const log = []
  const param = () => ({
    value: 1,
    changes: [],
    setValueAtTime(...args) {
      this.changes.push(['set', ...args])
    },
    linearRampToValueAtTime(...args) {
      this.changes.push(['linear', ...args])
    },
    exponentialRampToValueAtTime(...args) {
      this.changes.push(['exp', ...args])
    },
    cancelScheduledValues(...args) {
      this.changes.push(['cancel', ...args])
    },
    setTargetAtTime(...args) {
      this.changes.push(['target', ...args])
    },
  })
  const frequency = param()
  const node = (more) => ({ connect: (to) => to, disconnect() {}, ...more })
  const ctx = {
    currentTime: 0,
    destination: {},
    createGain: () => node({ gain: param() }),
    createBiquadFilter: () => node({ frequency }),
    createBufferSource() {
      const entry = {}
      return node({
        start: (at, from) => log.push(Object.assign(entry, { at, bar: Math.round(from / BAR) })),
        connect(to) {
          entry.gain = to.gain.changes
          return to
        },
        stop: (at = ctx.currentTime) => (entry.stopped = at),
      })
    },
  }
  const run = (song, until) => {
    for (; ctx.currentTime < until; ctx.currentTime += 0.095) song.tick()
  }
  return { ctx, log, run, frequency }
}
const buffer = { sampleRate: RATE, getChannelData: () => new Float32Array(10).fill(0.5) }

test('the song goes round verse and chorus, and leaves the pigeon out', () => {
  const { ctx, log, run } = stage()
  run(createSong(ctx, buffer), 58 * BAR)
  assert.deepEqual(
    log.map((entry) => entry.bar),
    [0, 4],
  )
  assert.ok(Math.abs(log[1].at - 0.05 - 32 * BAR) < 1e-9, 'on the beat, to the sample')
})

test('the pigeon changes the song on the beat, and beating it earns the last chorus', () => {
  const { ctx, log, run } = stage()
  const song = createSong(ctx, buffer)
  run(song, 10)
  song.turn('boss')
  song.turn('boss')
  assert.equal(log.length, 2)
  assert.equal(log[1].bar, 32)
  assert.ok(log[1].at > ctx.currentTime && log[1].at - ctx.currentTime < BAR / 2 + 0.06)
  assert.ok(Math.abs((((log[1].at - 0.05) / (BAR / 2)) % 1) - 0.5) > 0.499, 'a half bar')
  assert.equal(song.key, 0)
  run(song, 28)
  assert.equal(song.now, 'boss')
  song.turn('prize')
  run(song, 30)
  assert.equal(song.now, 'prize')
  assert.equal(song.key, 2)
  run(song, 30 + 17 * BAR)
  assert.equal(song.now, 'verse')
  assert.equal(song.key, 0)
})

test('changing its mind before the beat drops the part that was lined up', () => {
  const { ctx, log, run } = stage()
  const song = createSong(ctx, buffer)
  run(song, 10)
  song.turn('boss')
  song.turn('verse')
  assert.equal(log[1].stopped, ctx.currentTime)
  run(song, 12)
  assert.equal(song.now, 'verse')
})

test('both parts crossfade on the same clock, even across a pause just before the switch', () => {
  const { ctx, log } = stage()
  const song = createSong(ctx, buffer)
  ctx.currentTime = 4.1
  song.turn('boss')
  const at = log[1].at
  ctx.currentTime = at - 0.009
  for (let i = 0; i < 12; i++) song.tick()
  assert.equal(song.now, 'intro')
  assert.equal(log[0].stopped, undefined)
  ctx.currentTime = at
  assert.equal(song.now, 'boss')
  assert.deepEqual(log[0].gain.slice(-2), [
    ['set', 1, at],
    ['linear', 0, at + 0.018],
  ])
  assert.deepEqual(log[1].gain, [
    ['set', 0, at],
    ['linear', 1, at + 0.018],
  ])
  assert.ok(log[0].stopped > at + 0.018 && log[0].stopped <= at + 0.021)
})

test('victory stays 3 dB lower through the start of its outgoing fade', () => {
  const { ctx, log } = stage()
  const song = createSong(ctx, buffer, 'boss')
  ctx.currentTime = 1
  song.turn('prize')
  const win = log[1]
  assert.deepEqual(win.gain.at(-1), ['linear', Math.SQRT1_2, win.at + 0.018])
  ctx.currentTime = win.at + 2
  song.calm()
  const verse = log[2]
  assert.deepEqual(win.gain.slice(-2), [
    ['set', Math.SQRT1_2, verse.at],
    ['linear', 0, verse.at + 0.018],
  ])
  assert.deepEqual(verse.gain.at(-1), ['linear', 1, verse.at + 0.018])
})

test('a last-moment cue replaces the loop on its boundary and never runs into the next recording', () => {
  const { ctx, log } = stage()
  const song = createSong(ctx, buffer, 'boss')
  ctx.currentTime = 0.05 + 6 * BAR - 0.2
  song.tick()
  const end = log[1].at
  ctx.currentTime = end - 0.02
  song.turn('prize')
  assert.equal(log[1].stopped, ctx.currentTime)
  assert.equal(log[2].at, end)
  assert.equal(log[2].bar, 40)
  assert.equal(song.key, 0)
  ctx.currentTime = end
  assert.equal(song.key, 2)
})

test('reset retires a pending boss, restores the filter and exits a prize without a second cue', () => {
  const { ctx, log, frequency } = stage()
  const song = createSong(ctx, buffer, 'verse')
  ctx.currentTime = 2.5
  song.turn('boss')
  song.punch(0.6)
  ctx.currentTime += 0.045
  song.calm()
  assert.equal(log[1].stopped, ctx.currentTime)
  assert.deepEqual(log[0].gain.at(-1), ['cancel', log[1].at])
  assert.deepEqual(frequency.changes.at(-1), ['target', 20000, ctx.currentTime, 0.02])
  ctx.currentTime += 1
  assert.equal(song.now, 'verse')
  song.turn('prize')
  ctx.currentTime += 1
  assert.equal(song.now, 'prize')
  song.calm()
  song.calm()
  ctx.currentTime += 1
  assert.equal(song.now, 'verse')
  assert.equal(log.length, 4)
})
