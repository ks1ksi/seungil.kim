// The song follows the run. Bars of static/assets/rooftop-rush.mp3 (see
// tools/song.py), each part with what comes after it. An ordinary run goes round
// verse and chorus. The pigeon brings its own part, and only beating it earns
// the last chorus, a whole tone higher.
export const BAR = 1.6
const PARTS = {
  intro: { from: 0, to: 32, then: 'verse' },
  verse: { from: 4, to: 32, then: 'verse' },
  boss: { from: 32, to: 38, then: 'boss' },
  prize: { from: 40, to: 56, then: 'verse', key: 2 },
}
const OPEN = 20000

export function createSong(ctx, buffer, first = 'intro') {
  // Decoders differ in how much silence they leave in front.
  const data = buffer.getChannelData(0)
  let lead = 0
  while (lead < 8000 && Math.abs(data[lead]) < 0.004) lead++
  lead = lead < 8000 ? lead / buffer.sampleRate : 0

  const level = ctx.createGain()
  const tone = ctx.createBiquadFilter()
  level.gain.value = 0.42
  tone.type = 'lowpass'
  tone.frequency.value = OPEN
  tone.connect(level).connect(ctx.destination)

  let part, next
  function start(name, at) {
    const { from, to } = PARTS[name]
    const source = ctx.createBufferSource()
    const gain = ctx.createGain()
    source.buffer = buffer
    source.connect(gain).connect(tone)
    source.start(at, lead + from * BAR)
    return { name, at, end: at + (to - from) * BAR, source, gain: gain.gain }
  }
  function drop({ source }) {
    source.stop()
    source.disconnect()
  }
  function line(name, at) {
    if (next) {
      drop(next)
      part.gain.cancelScheduledValues(0)
    }
    next = start(name, at)
    part.gain.setValueAtTime(1, Math.max(ctx.currentTime, at - 0.014))
    part.gain.linearRampToValueAtTime(0, at + 0.004)
  }
  function settle() {
    if (!next || ctx.currentTime < next.at - 0.03) return
    const old = part
    part = next
    next = null
    setTimeout(() => drop(old), 120)
  }
  part = start(first, ctx.currentTime + 0.05)
  return {
    // Call this a few times a second. The next part is lined up ahead of time.
    tick() {
      settle()
      if (!next && part.end - ctx.currentTime < 0.6) line(PARTS[part.name].then, part.end)
    },
    // Changes at the next half bar, so the beat never stumbles.
    turn(name) {
      settle()
      if ((next ?? part).name === name) return
      const half = BAR / 2
      const now = ctx.currentTime
      line(name, part.at + Math.max(1, Math.ceil((now + 0.05 - part.at) / half)) * half)
    },
    // Under water until the paw lands.
    punch(wait) {
      const now = ctx.currentTime
      const f = tone.frequency
      f.cancelScheduledValues(now)
      f.setValueAtTime(OPEN, now)
      f.exponentialRampToValueAtTime(320, now + 0.09)
      f.setValueAtTime(320, now + wait - 0.02)
      f.exponentialRampToValueAtTime(OPEN, now + wait + 0.05)
    },
    // Semitones above the key the effects are written in.
    get key() {
      return PARTS[(next && ctx.currentTime >= next.at ? next : part).name].key ?? 0
    },
    get now() {
      settle()
      return part.name
    },
  }
}
