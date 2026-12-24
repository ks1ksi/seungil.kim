import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mute, muted, saveSound, setVolume, volume } from '../src/mute.mjs'
import { createOutput } from '../src/output.mjs'

function settings(t, initial = {}) {
  const store = new Map(Object.entries(initial))
  globalThis.window = {}
  globalThis.localStorage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
  }
  t.after(() => {
    delete globalThis.window
    delete globalThis.localStorage
  })
  return store
}

test('volume preserves a previous mute, survives reload and restores the last audible level', (t) => {
  const store = settings(t, { 'cheese-sound-v1': 'off' })
  assert.equal(muted(), true)
  assert.equal(volume(), 100)
  setVolume(34)
  assert.equal(muted(), false)
  assert.equal(store.has('cheese-volume-v1'), false)
  setVolume(0)
  saveSound()
  globalThis.window = {}
  assert.equal(muted(), true)
  assert.equal(volume(), 34)
  mute(false)
  globalThis.window = {}
  assert.equal(muted(), false)
  assert.equal(volume(), 34)
})

test('invalid storage falls back to the original mix and a disabled store still shares one level', (t) => {
  settings(t, { 'cheese-volume-v1': '234' })
  assert.equal(volume(), 100)
  globalThis.localStorage = {
    getItem() {
      throw new Error('blocked')
    },
    setItem() {
      throw new Error('blocked')
    },
  }
  globalThis.window = {}
  assert.equal(muted(), false)
  setVolume(123)
  assert.equal(volume(), 100)
  setVolume(44.1)
  setVolume(NaN)
  setVolume(-1)
  assert.equal(muted(), true)
  mute(false)
  assert.equal(volume(), 44)
})

test('the final fader ramps, never boosts and cancels a pending suspension on rapid resume', async (t) => {
  settings(t)
  const changes = []
  let paused = 0
  const ctx = {
    currentTime: 4,
    destination: {},
    createGain: () => ({
      connect(to) {
        assert.equal(to, ctx.destination)
      },
      gain: { setTargetAtTime: (...args) => changes.push(args) },
    }),
    async resume() {},
    async suspend() {
      paused++
    },
  }
  const out = createOutput(ctx)
  assert.equal(out.node.gain.value, 0)
  await out.start()
  setVolume(34)
  out.level()
  out.level()
  out.stop()
  await out.start()
  await new Promise((resolve) => setTimeout(resolve, 115))
  assert.equal(paused, 0)
  assert.deepEqual(changes, [
    [1, 4, 0.012],
    [0.34, 4, 0.012],
    [0, 4, 0.012],
    [0.34, 4, 0.012],
  ])
  out.stop()
  await new Promise((resolve) => setTimeout(resolve, 115))
  assert.equal(paused, 1)
})
