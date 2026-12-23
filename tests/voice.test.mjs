import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calls, sing, hum } from '../src/voice.mjs'
import { createSong, BAR } from '../src/song.mjs'

const RATE = 44100
const rms = (data) => Math.sqrt(data.reduce((sum, v) => sum + v * v, 0) / data.length)
function dice(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

test('every call of Cheese is short, clean and never quite the same', () => {
  for (const name of calls) {
    const a = sing(name, RATE, dice(7))
    const b = sing(name, RATE, dice(8))
    assert.ok(a.every(Number.isFinite), name)
    assert.ok(a.length > RATE * 0.25 && a.length < RATE * 1.3, name)
    assert.ok(rms(a) > 0.08, name + ' can be heard')
    assert.ok(Math.max(...a.map(Math.abs)) <= 0.901, name + ' does not clip')
    // No click at either end.
    assert.ok(Math.abs(a[0]) < 0.02 && Math.abs(a.at(-1)) < 0.02, name)
    assert.notEqual(a.length, b.length, name)
  }
  assert.ok(sing('hello', 48000, dice(3)).every(Number.isFinite))
})

test('the purr goes round without a gap', () => {
  const loop = hum(RATE, dice(5))
  assert.ok(loop.every(Number.isFinite))
  assert.ok(Math.abs(loop[0] - loop.at(-1)) < 0.12)
})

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
