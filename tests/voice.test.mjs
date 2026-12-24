import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createGameVoice, createSound } from '../src/sound.mjs'
import { createVoice, load } from '../src/voice.mjs'
import clips from '../src/meows.json' with { type: 'json' }

function recordCalls() {
  const log = []
  const ctx = {
    createBufferSource: () => ({
      playbackRate: {},
      connect: (gain) => gain,
      start: (at, offset, duration) => log.push({ at, clip: [offset, duration] }),
    }),
    createGain: () => ({ gain: { setTargetAtTime() {} }, connect() {}, disconnect() {} }),
  }
  return { call: createGameVoice(ctx, {}), log }
}

test('fish and treats share a cooldown, including the time reserved for a punch', () => {
  const { call, log } = recordCalls()
  call('fish', 0)
  call('treat', 1)
  call('fish', 2.99)
  call('treat', 3)
  call('punch', 6.5)
  call('fish', 6.2)
  call('treat', 9.49)
  call('fish', 9.5)
  assert.deepEqual(
    log.map((c) => c.at),
    [0, 3, 6.5, 9.5],
  )
})

test('a recent pickup never silences the rescue, the landing or the fall', () => {
  const { call, log } = recordCalls()
  call('treat', 1)
  call('punch', 1.7)
  call('rescue', 2.4)
  call('fall', 3.3)
  assert.deepEqual(
    log.map((c) => c.clip),
    [clips.ask, clips.hey, clips.cheer, clips.hello],
  )
  assert.equal(new Set(log.map((c) => c.clip[0])).size, 4)
})

test('rapid meals fade the previous bite and discard sounds still loading on exit', async (t) => {
  globalThis.window = { cheeseMuted: false }
  globalThis.document = { hidden: false }
  t.after(() => {
    delete globalThis.window
    delete globalThis.document
  })
  const started = []
  class Audio {
    state = 'running'
    currentTime = 0
    async suspend() {}
    decodeAudioData(data, done) {
      done(data)
    }
    createGain() {
      const gain = {
        setTargetAtTime(value) {
          this.value = value
        },
      }
      return { gain, connect() {}, disconnect() {} }
    }
    createBufferSource() {
      return {
        playbackRate: {},
        connect(node) {
          this.node = node
          return node
        },
        start() {
          started.push(this.node.gain)
        },
      }
    }
  }
  const file = 'data:application/octet-stream;base64,AA=='
  const voice = createVoice({ meow: file, eats: file, purr: file }, Audio)
  voice.wake()
  t.after(() => voice.hush())
  const pending = [voice.eat('tuna'), voice.purr(1)]
  voice.interrupt()
  await Promise.all(pending)
  assert.equal(started.length, 0)
  await voice.eat('churu')
  await voice.eat('mackerel')
  assert.deepEqual(
    started.map((gain) => gain.value),
    [0, 0.45],
  )
  voice.interrupt()
  assert.equal(started[1].value, 0)
})

test('home and game share in-flight files and allow the next request to retry a failure', async (t) => {
  globalThis.window = { document: { baseURI: 'https://site.invalid/' } }
  t.after(() => {
    delete globalThis.window
  })
  const payload = new ArrayBuffer(4)
  let fetches = 0
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: ++fetches > 1,
    arrayBuffer: async () => payload,
  }))
  const first = load('cat')
  assert.equal(load('/cat'), first)
  await assert.rejects(first)
  assert.equal(await load('cat'), payload)
  assert.equal(await load('cat'), payload)
  assert.equal(fetches, 2)
})

test('a browser without Web Audio requests no recordings and can keep playing silently', () => {
  globalThis.window = {}
  const original = globalThis.fetch
  const files = []
  globalThis.fetch = async (url) => {
    files.push(url)
    throw Error('unexpected fetch')
  }
  try {
    createVoice({ meow: 'cat', eats: 'eat', purr: 'purr' }).wake()
    const sound = createSound('track', 'cat')
    sound.want(true)
    sound.ready()
    sound.wake()
    sound.effect('jump')
    assert.deepEqual(files, [])
  } finally {
    globalThis.fetch = original
    delete globalThis.window
  }
})
