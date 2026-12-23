import { muted } from './mute.mjs'

// The voice of Cheese: one real meow and one real purr (see tools/cat.py).
// Where the file of the purr goes round, in seconds. It has a spare edge on
// both sides, so it does not matter how much silence a decoder adds.
const ROUND = [0.15, 0.15 + 6.0242]

// Where each meal lies in its file, and how long it is.
const BITES = { tuna: [0.08, 1.65], mackerel: [1.88, 0.85], churu: [2.88, 2.15] }

export const load = (url) => fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(url))))
export const decode = (ctx, data) =>
  new Promise((done, fail) => {
    // Decoding empties the data, and an old Safari has no promise to return.
    ctx.decodeAudioData(data.slice(0), done, fail)?.catch?.(fail)
  })

// Says it a little higher or lower each time, as a cat would. Returns the
// gain, to cut it short.
export function meow(ctx, buffer, at, { pitch = 1, loud = 1 } = {}) {
  const source = ctx.createBufferSource()
  const gain = ctx.createGain()
  source.buffer = buffer
  source.playbackRate.value = pitch * (0.96 + Math.random() * 0.08)
  gain.gain.value = loud
  source.connect(gain).connect(ctx.destination)
  source.start(at)
  source.onended = () => gain.disconnect()
  return gain.gain
}

// Plays into a page that somebody has touched. Before that, browsers keep quiet
// and so does Cheese.
export function createVoice(files, Audio = window.AudioContext || window.webkitAudioContext) {
  const wait = {}
  const sound = {}
  let ctx, last, eating, purring, rest
  for (const name of ['meow', 'purr', 'eats']) {
    wait[name] = load(files[name])
    wait[name].catch(() => {})
  }
  // The sound card sleeps again soon after the last sound.
  const until = (seconds) => {
    clearTimeout(rest)
    rest = setTimeout(() => ctx.suspend().catch(() => {}), seconds * 1000 + 2500)
  }
  const heard = () => {
    if (!ctx || document.hidden || muted()) return false
    if (ctx.state !== 'running') ctx.resume().catch(() => {})
    return true
  }
  return {
    // Call this from a real press, or browsers will not allow any sound.
    wake() {
      if (!Audio || muted()) return
      if (!ctx) {
        try {
          ctx = new Audio()
        } catch {
          return
        }
        for (const name in wait)
          sound[name] = wait[name]
            .then((data) => decode(ctx, data))
            .then((buffer) => (sound[name] = buffer))
            .catch(() => null)
      }
      heard()
      until(3)
    },
    hush() {
      ctx?.suspend().catch(() => {})
    },
    async say(how) {
      if (!heard()) return
      const asked = performance.now()
      const buffer = await sound.meow
      // Too late is worse than not at all.
      if (!buffer || performance.now() - asked > 600) return
      // One mouth, one call.
      last?.setTargetAtTime(0, ctx.currentTime, 0.02)
      eating?.setTargetAtTime(0, ctx.currentTime, 0.02)
      last = meow(ctx, buffer, ctx.currentTime + 0.01, { loud: 0.5, ...how })
      until(purring ? 3 : 1)
    },
    async eat(kind) {
      if (!heard()) return
      const asked = performance.now()
      const buffer = await sound.eats
      if (!buffer || performance.now() - asked > 300) return
      const source = ctx.createBufferSource()
      const gain = ctx.createGain()
      source.buffer = buffer
      gain.gain.value = 0.45
      source.connect(gain).connect(ctx.destination)
      source.start(0, ...BITES[kind])
      source.onended = () => gain.disconnect()
      eating = gain.gain
      until(3)
    },
    // Purrs for this long. Asking again while it lasts goes on without a break.
    async purr(seconds) {
      if (!heard()) return
      const buffer = await sound.purr
      if (!buffer) return
      const now = ctx.currentTime
      if (!purring) {
        const source = ctx.createBufferSource()
        const gain = ctx.createGain()
        source.buffer = buffer
        source.loop = true
        source.loopStart = ROUND[0]
        source.loopEnd = ROUND[1]
        gain.gain.value = 0
        source.connect(gain).connect(ctx.destination)
        source.start(now, ROUND[0])
        purring = { source, gain }
      }
      const { source, gain } = purring
      gain.gain.cancelScheduledValues(now)
      gain.gain.setTargetAtTime(0.42, now, 0.15)
      gain.gain.setTargetAtTime(0, now + seconds, 0.2)
      clearTimeout(purring.end)
      purring.end = setTimeout(() => {
        source.stop()
        gain.disconnect()
        purring = null
      }, seconds * 1000 + 1100)
      until(seconds + 1)
    },
  }
}
