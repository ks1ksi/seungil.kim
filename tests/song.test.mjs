import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSong, BAR } from '../src/song.mjs'

const RATE = 44100
// Just enough of an audio context to follow what is played when.
function stage() {
  const log = []
  const param = () => ({ value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} })
  const node = (more) => ({ connect: (to) => to, disconnect() {}, ...more })
  const ctx = {
    currentTime: 0,
    destination: {},
    createGain: () => node({ gain: param() }),
    createBiquadFilter: () => node({ frequency: param() }),
    createBufferSource() {
      const entry = {}
      return node({
        start: (at, from) => log.push(Object.assign(entry, { at, bar: Math.round(from / BAR) })),
        stop: () => (entry.stopped = ctx.currentTime),
      })
    },
  }
  const run = (song, until) => {
    for (; ctx.currentTime < until; ctx.currentTime += 0.095) song.tick()
  }
  return { ctx, log, run }
}
const buffer = { sampleRate: RATE, getChannelData: () => new Float32Array(10).fill(0.5) }

test('the song goes round verse and chorus, and leaves the pigeon out', () => {
  const { ctx, log, run } = stage()
  run(createSong(ctx, buffer), 58 * BAR)
  assert.deepEqual(log.map((entry) => entry.bar), [0, 4])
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
