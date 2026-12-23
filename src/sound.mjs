// Quiet, user-initiated chiptune. No sampler files or automatic playback.
const voicings = [
  [38, 54, 57, 61, 64],
  [37, 52, 57, 61, 64],
  [35, 50, 54, 57, 61],
  [33, 49, 52, 57, 59],
  [31, 47, 50, 54, 57],
  [30, 45, 49, 52, 57],
  [28, 47, 50, 54, 55],
  [33, 49, 52, 54, 59],
]
const tune = [
  [74, 0, 0, 69, 0, 71, 0, 0],
  [73, 0, 0, 69, 0, 66, 0, 0],
  [69, 0, 0, 0, 66, 0, 64, 0],
  [61, 0, 0, 64, 0, 0, 0, 0],
  [62, 0, 0, 66, 0, 69, 0, 0],
  [71, 0, 0, 69, 0, 66, 0, 0],
  [64, 0, 0, 67, 0, 66, 0, 0],
  [64, 0, 0, 61, 0, 0, 0, 0],
]
const BAR = 1.6
const freq = (step) => 440 * Math.pow(2, (step - 69) / 12)
export function createSound(song) {
  let track, level
  let ctx,
    out,
    beat = 0,
    timer,
    next = 0
  let wanted = false,
    held = false
  function note(midi, t, length, level, type = 'triangle', slide = 0) {
    if (!ctx || !wanted || held || ctx.state !== 'running') return
    const osc = ctx.createOscillator(),
      gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq(midi), t)
    if (slide) osc.frequency.exponentialRampToValueAtTime(freq(midi + slide), t + length * 0.83)
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.linearRampToValueAtTime(level, t + Math.min(0.015, length * 0.15))
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length)
    osc.connect(gain).connect(out)
    osc.start(t)
    osc.stop(t + length + 0.01)
    osc.onended = () => {
      osc.disconnect()
      gain.disconnect()
    }
  }
  function schedule() {
    // The song takes over once it has arrived. Offline, this tune plays on.
    if (!ctx || track || !wanted || held || ctx.state !== 'running') return
    next = Math.max(next, ctx.currentTime + 0.014)
    while (next < ctx.currentTime + 0.22) {
      const bar = Math.floor(beat / 8) % 8,
        j = beat % 8
      const chord = voicings[bar]
      if (j % 4 === 0) note(chord[0], next, 0.93, 0.123, 'sine')
      note(chord[[1, 3, 2, 4, 2, 3, 4, 3][j]], next, 0.52, j % 2 ? 0.019 : 0.038)
      const melody = tune[bar][j]
      if (melody) {
        note(melody, next, 0.64, 0.053)
        note(melody + 12, next + 0.002, 0.255, 0.009, 'sine')
        note(melody, next + 0.315, 0.5, 0.011, 'sine')
      }
      next += 60 / 90 / 2
      beat = (beat + 1) % 64
    }
  }
  function effect(name, count = 1) {
    if (!ctx || held || !wanted) return
    const now = ctx.currentTime + 0.005
    if (name === 'jump' || name === 'double') {
      note(name === 'double' ? 69 : 62, now, 0.16, 0.068, 'triangle', 10)
    } else if (name === 'spring') {
      note(55, now, 0.27, 0.082, 'triangle', 22)
      note(71, now + 0.11, 0.29, 0.038, 'sine', 9)
    } else if (name === 'collect') {
      const pitch = [69, 71, 74, 76, 78, 81][(count - 1) % 6]
      note(pitch, now, 0.26, 0.063)
      note(pitch + 12, now + 0.065, 0.42, 0.045, 'sine')
    } else if (name === 'pair') {
      note(78, now, 0.26, 0.048)
      note(86, now + 0.055, 0.34, 0.053, 'sine')
    } else if (name === 'arrive') {
      note([74, 76, 78, 81, 83, 86, 88, 90, 93, 95][count - 1], now, 0.24, 0.024, 'sine')
    } else if (name === 'lap') {
      for (const [i, p] of [74, 78, 81, 86].entries()) note(p, now + 0.09 * i, 0.48, 0.046)
    } else if (name === 'treat' || name === 'fish') {
      for (const [i, p] of [74, 81, 83].entries()) note(p, now + 0.08 * i, 0.24, 0.06, 'sine')
    } else if (name === 'perfect') {
      note(93, now, 0.12, 0.03, 'sine')
      note(98, now + 0.05, 0.22, 0.034, 'sine')
    } else if (name === 'boss') {
      for (const i of [0, 1, 2]) note(50, now + 0.16 * i, 0.15, 0.09, 'square', 1)
    } else if (name === 'rescue') {
      for (const [i, p] of [74, 78, 81, 86, 90].entries()) note(p, now + 0.07 * i, 0.5, 0.06)
    } else if (name === 'fall') note(64, now, 0.24, 0.056, 'triangle', -13)
    else if (name === 'pet') {
      note(71, now, 0.15, 0.044, 'triangle', 5)
      note(76, now + 0.11, 0.24, 0.045, 'triangle', -7)
    }
  }
  // Fetched only when somebody turns the sound on. After the intro it loops
  // between the first verse and the end of the last chorus.
  async function loadSong() {
    if (!song) return
    try {
      const response = await fetch(song)
      if (!response.ok) return
      const data = await response.arrayBuffer()
      const buffer = await new Promise((done, fail) => {
        const p = ctx.decodeAudioData(data, done, fail)
        p?.catch?.(fail)
      })
      track = ctx.createBufferSource()
      track.buffer = buffer
      track.loop = true
      track.loopStart = 4 * BAR
      track.loopEnd = 56 * BAR
      level = ctx.createGain()
      level.gain.value = 0.42
      track.connect(level).connect(ctx.destination)
      track.start(ctx.currentTime + 0.05)
    } catch {
      track = null
    }
  }
  function sync() {
    clearInterval(timer)
    if (!ctx) return
    const on = wanted && !held
    if (on) {
      ctx
        .resume()
        .then(schedule)
        .catch(() => {})
      next = ctx.currentTime + 0.025
      timer = setInterval(schedule, 95)
    } else if (ctx.state === 'running') ctx.suspend().catch(() => {})
  }
  return {
    effect,
    toggle() {
      if (!ctx) {
        const Synth = window.AudioContext || window.webkitAudioContext
        if (!Synth) return false
        try {
          ctx = new Synth()
          out = ctx.createBiquadFilter()
          out.type = 'lowpass'
          out.frequency.value = 3200
          out.Q.value = 0.5
          out.connect(ctx.destination)
          loadSong()
        } catch {
          return false
        }
      }
      wanted = !wanted
      sync()
      return wanted
    },
    hold(flag) {
      if (flag === held) return
      held = flag
      sync()
    },
  }
}
