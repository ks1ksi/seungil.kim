import { muted } from './mute.mjs'
import { audioContextType, createOutput } from './output.mjs'
import clips from './meows.json' with { type: 'json' }

// Four calls from one cat share a buffer. tools/cat.py writes the clip times.
// Where the file of the purr goes round, in seconds. It has a spare edge on
// both sides, so it does not matter how much silence a decoder adds.
const ROUND = [0.15, 0.15 + 6.0242]

// Where each meal lies in its file, and how long it is.
const BITES = { tuna: [0.08, 1.65], mackerel: [1.88, 0.85], churu: [2.88, 2.15] }
export const mealDuration = (kind) => BITES[kind][1] * 1000

// The same cat recording is used by two independently loaded bundles.
// Share the in-flight bytes, never an AudioNode from a different context.
export function load(url) {
  // The home URL is relative, the game URL is rooted at the site.
  const base = window.document?.baseURI
  if (base && !url.startsWith('data:')) url = new URL(url, base).href
  const cache = (window.cheeseAudioFiles ??= new Map())
  if (cache.has(url)) return cache.get(url)
  const bytes = fetch(url).then((r) => {
    if (!r.ok) throw new Error(url)
    return r.arrayBuffer()
  })
  cache.set(url, bytes)
  bytes.catch(() => cache.delete(url))
  return bytes
}
export const decode = (ctx, data) =>
  new Promise((done, fail) => {
    // Decoding empties the data, and an old Safari has no promise to return.
    ctx.decodeAudioData(data.slice(0), done, fail)?.catch?.(fail)
  })

// Says it a little higher or lower each time, as a cat would. Returns the
// gain, to cut it short.
export function meow(ctx, buffer, at, { clip = 'hello', pitch = 1, loud = 1 } = {}, destination = ctx.destination) {
  const source = ctx.createBufferSource()
  const gain = ctx.createGain()
  source.buffer = buffer
  source.playbackRate.value = pitch * (0.96 + Math.random() * 0.08)
  gain.gain.value = loud
  source.connect(gain).connect(destination)
  source.start(at, ...clips[clip])
  source.onended = () => gain.disconnect()
  return gain.gain
}

// Plays into a page that somebody has touched. Before that, browsers keep quiet
// and so does Cheese.
export function createVoice(files, Audio = audioContextType()) {
  const wait = {}
  const sound = {}
  let ctx, output, mouth, purring, rest
  // Chewing and calling replace one another. A purr may accompany a call.
  let mouthRequest = 0
  let purrRequest = 0
  if (Audio) {
    for (const name of ['meow', 'purr', 'eats']) {
      wait[name] = load(files[name])
      wait[name].catch(() => {})
    }
  }
  // The sound card sleeps again soon after the last sound.
  const until = (seconds) => {
    clearTimeout(rest)
    rest = setTimeout(() => ctx.suspend().catch(() => {}), seconds * 1000 + 2500)
  }
  const heard = () => {
    if (!ctx || document.hidden || muted()) return false
    if (ctx.state !== 'running') output.start().catch(() => {})
    return true
  }
  // A new meal, a mute or leaving the page also cancels sounds still decoding.
  function interrupt() {
    mouthRequest++
    purrRequest++
    if (!ctx) return
    const now = ctx.currentTime
    mouth?.setTargetAtTime(0, now, 0.015)
    mouth = null
    if (purring) {
      const { source, gain, end } = purring
      clearTimeout(end)
      gain.gain.cancelScheduledValues(now)
      gain.gain.setTargetAtTime(0, now, 0.015)
      source.stop(now + 0.08)
      purring = null
    }
  }
  return {
    interrupt,
    // Call this from a real press, or browsers will not allow any sound.
    wake() {
      if (!Audio || muted()) return
      if (!ctx) {
        try {
          ctx = new Audio()
          output = createOutput(ctx)
        } catch {
          return
        }
        for (const name in wait)
          sound[name] = wait[name]
            .then((data) => decode(ctx, data))
            .then((buffer) => (sound[name] = buffer))
            .catch(() => null)
      }
      output.start().catch(() => {})
      until(3)
    },
    hush() {
      interrupt()
      clearTimeout(rest)
      output?.stop()
    },
    async say(how) {
      if (!heard()) return
      const id = ++mouthRequest
      const asked = performance.now()
      const buffer = await sound.meow
      // Too late is worse than not at all.
      if (!buffer || id !== mouthRequest || performance.now() - asked > 600 || !heard()) return
      // One mouth, one call.
      mouth?.setTargetAtTime(0, ctx.currentTime, 0.02)
      mouth = meow(ctx, buffer, ctx.currentTime + 0.01, { loud: 0.5, ...how }, output.node)
      until(purring ? 3 : 1)
    },
    async eat(kind) {
      if (!heard()) return
      const id = ++mouthRequest
      const asked = performance.now()
      const buffer = await sound.eats
      if (!buffer || id !== mouthRequest || performance.now() - asked > 300 || !heard()) return
      mouth?.setTargetAtTime(0, ctx.currentTime, 0.02)
      const source = ctx.createBufferSource()
      const gain = ctx.createGain()
      source.buffer = buffer
      gain.gain.value = 0.45
      source.connect(gain).connect(output.node)
      source.start(0, ...BITES[kind])
      source.onended = () => gain.disconnect()
      mouth = gain.gain
      until(3)
    },
    // Purrs for this long. Asking again while it lasts goes on without a break.
    async purr(seconds) {
      if (!heard()) return
      const id = purrRequest
      const buffer = await sound.purr
      if (!buffer || id !== purrRequest || !heard()) return
      const now = ctx.currentTime
      if (!purring) {
        const source = ctx.createBufferSource()
        const gain = ctx.createGain()
        source.buffer = buffer
        source.loop = true
        source.loopStart = ROUND[0]
        source.loopEnd = ROUND[1]
        gain.gain.value = 0
        source.connect(gain).connect(output.node)
        source.onended = () => gain.disconnect()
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
        purring = null
      }, seconds * 1000 + 1100)
      until(seconds + 1)
    },
  }
}
