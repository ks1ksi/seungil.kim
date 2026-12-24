// The song follows the run. Bars of static/assets/rooftop-rush.mp3 (see
// tools/song.py), each part with what comes after it. An ordinary run goes round
// verse and chorus. The pigeon brings its own part, and only beating it earns
// the last chorus, a whole tone higher.
export const BAR = 1.6
const PARTS = {
  intro: { from: 0, to: 32, then: 'verse' },
  verse: { from: 4, to: 32, then: 'verse' },
  boss: { from: 32, to: 38, then: 'boss' },
  // The recorded victory is 5.4 LU louder than the boss. Take 3 dB
  // off that section only, leaving the lift and the effects intact.
  prize: { from: 40, to: 56, then: 'verse', key: 2, trim: Math.SQRT1_2 },
}
const OPEN = 20000
// A short linear overlap keeps the downbeat in place while the two
// existing recordings exchange gain. All times use the audio clock.
const FADE = 0.018

export function createSong(ctx, buffer, first = 'intro', destination = ctx.destination) {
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
  tone.connect(level).connect(destination)

  let part, next
  function start(name, at) {
    const { from, to, trim = 1 } = PARTS[name]
    const source = ctx.createBufferSource()
    const gain = ctx.createGain()
    source.buffer = buffer
    source.connect(gain).connect(tone)
    // Buffer starts can round to the previous sample while automation
    // starts on the next one. The unscheduled gain must be silent too.
    gain.gain.value = 0
    gain.gain.setValueAtTime(0, at)
    gain.gain.linearRampToValueAtTime(trim, at + FADE)
    source.onended = () => {
      source.disconnect()
      gain.disconnect()
    }
    source.start(at, lead + from * BAR)
    return { name, at, end: at + (to - from) * BAR, source, trim, gain: gain.gain }
  }
  function cancelNext() {
    if (!next) return
    next.source.stop()
    part.gain.cancelScheduledValues(next.at)
    next = null
  }
  function line(name, at) {
    cancelNext()
    const startAt = Math.max(at, ctx.currentTime + 0.005)
    next = start(name, startAt)
    part.gain.setValueAtTime(part.trim, startAt)
    part.gain.linearRampToValueAtTime(0, startAt + FADE)
  }
  function settle() {
    if (!next || ctx.currentTime < next.at) return
    // A pause freezes AudioContext time. A wall-clock timer could otherwise
    // cut off the outgoing track before the scheduled fade has finished.
    part.source.stop(next.at + FADE + 0.002)
    part = next
    next = null
  }
  function turn(name) {
    settle()
    if ((next ?? part).name === name) return
    const half = BAR / 2
    const now = ctx.currentTime
    if (part.name === name && part.end - now > 0.6) return cancelNext()
    // A cue in the last 50 ms must replace the scheduled loop at its
    // boundary. Waiting one more beat would leak audio from the next section.
    const beat = part.at + Math.max(1, Math.ceil((now + 0.05 - part.at) / half)) * half
    line(name, Math.min(beat, part.end))
  }
  part = start(first, ctx.currentTime + 0.05)
  return {
    // Call this a few times a second. The next part is lined up ahead of time.
    tick() {
      settle()
      if (!next && part.end - ctx.currentTime < 0.6) line(PARTS[part.name].then, part.end)
    },
    // Changes at the next half bar, so the beat never stumbles.
    turn,
    calm() {
      settle()
      const current = (next ?? part).name
      if (current === 'boss' || current === 'prize') turn('verse')
      const now = ctx.currentTime
      const f = tone.frequency
      if (f.cancelAndHoldAtTime) f.cancelAndHoldAtTime(now)
      else {
        const current = f.value
        f.cancelScheduledValues(now)
        f.setValueAtTime(current, now)
      }
      f.setTargetAtTime(OPEN, now, 0.02)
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
