// The voice of Cheese. No recordings: a buzz from the throat goes through a
// small mouth that opens and closes, so every call comes out a little different.
// Measured against a real cat: with the mouth open, one narrow resonance lifts
// the second overtone some 15 to 20 dB above the note itself, a shut mouth is
// 15 dB quieter, and the note climbs a little, stays there, and sinks.
//
// pitch and mouth are [when, value] points over the length of a call. The mouth
// goes from 0, shut, to 1, a wide "ah". rough adds a growl, and roll the "rrr".
const CALLS = {
  hello: { time: 0.82, pitch: [[0, 540], [0.26, 690], [0.62, 710], [1, 560]], mouth: [[0, 0.02], [0.12, 0.12], [0.34, 1], [0.68, 0.9], [1, 0]] },
  ask: { time: 0.6, pitch: [[0, 500], [0.35, 580], [1, 800]], mouth: [[0, 0], [0.3, 0.15], [0.6, 0.9], [0.85, 0.8], [1, 0.2]], roll: 0.35 },
  mew: { time: 0.36, pitch: [[0, 700], [0.35, 840], [1, 720]], mouth: [[0, 0.05], [0.4, 0.9], [0.65, 0.7], [1, 0]] },
  nya: { time: 0.5, pitch: [[0, 600], [0.25, 780], [0.7, 790], [1, 640]], mouth: [[0, 0], [0.12, 0.08], [0.32, 1], [0.75, 0.9], [1, 0.1]] },
  yow: { time: 0.5, pitch: [[0, 720], [0.2, 880], [0.6, 800], [1, 520]], mouth: [[0, 0.2], [0.18, 1], [0.65, 0.9], [1, 0.05]], rough: 0.5 },
  sad: { time: 1.05, pitch: [[0, 600], [0.22, 700], [0.6, 620], [1, 440]], mouth: [[0, 0.02], [0.28, 0.85], [0.6, 0.6], [1, 0]] },
  trill: { time: 0.46, pitch: [[0, 420], [0.5, 510], [1, 700]], mouth: [[0, 0.1], [0.6, 0.2], [0.85, 0.45], [1, 0.2]], roll: 0.9 },
  yum: {
    time: 1.05,
    pitch: [[0, 480], [0.16, 580], [0.33, 480], [0.5, 600], [0.66, 480], [0.83, 560], [1, 420]],
    mouth: [[0, 0.05], [0.15, 0.75], [0.32, 0.05], [0.48, 0.8], [0.65, 0.05], [0.8, 0.7], [1, 0]],
    rough: 0.25,
  },
  yawn: { time: 1.15, pitch: [[0, 540], [0.35, 720], [0.65, 660], [1, 420]], mouth: [[0, 0.05], [0.4, 1], [0.75, 0.9], [1, 0.05]], breath: 0.1 },
}
export const calls = Object.keys(CALLS)

const ease = (points, u) => {
  let i = 1
  while (i < points.length - 1 && points[i][0] < u) i++
  const [a, from] = points[i - 1]
  const [b, to] = points[i]
  const k = Math.min(1, Math.max(0, (u - a) / (b - a)))
  return from + (to - from) * k * k * (3 - 2 * k)
}
// A resonance of the mouth.
const ring = () => {
  let a1 = 0, a2 = 0, gain = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0
  return {
    tune(hz, width, rate) {
      const w = (2 * Math.PI * Math.min(hz, rate * 0.45)) / rate
      const al = (Math.sin(w) * width) / (2 * hz)
      gain = al / (1 + al)
      a1 = (-2 * Math.cos(w)) / (1 + al)
      a2 = (1 - al) / (1 + al)
    },
    pass(x) {
      const y = gain * (x - x2) - a1 * y1 - a2 * y2
      x2 = x1
      x1 = x
      y2 = y1
      return (y1 = y)
    },
  }
}
const level = (data, peak) => {
  let top = 0
  for (const v of data) top = Math.max(top, Math.abs(v))
  for (let i = 0; i < data.length; i++) data[i] *= peak / (top || 1)
  return data
}

export function sing(name, rate, random = Math.random) {
  const { time, pitch, mouth, rough = 0, roll = 0, breath = 0.03 } = CALLS[name]
  // Nobody says it twice in quite the same way.
  const high = 1 + (random() - 0.5) * 0.12
  const length = Math.round(time * (1 + (random() - 0.5) * 0.16) * rate)
  const data = new Float32Array(length)
  const [f1, f2, f3] = [ring(), ring(), ring()]
  let phase = 0, dull = 0, drift = 0, hz = 0, open = 0
  for (let i = 0; i < length; i++) {
    const t = i / rate
    const u = i / length
    if (i % 32 === 0) {
      drift += (random() - 0.5) * 0.012 - drift * 0.06
      open = ease(mouth, u)
      const shake = Math.sin(2 * Math.PI * 6.4 * t) * 0.012 * Math.min(1, t / 0.25)
      hz = ease(pitch, u) * high * (1 + drift + shake)
      // From "m" through "ee" to "ah", in a mouth far smaller than ours.
      f1.tune(620 + (Math.max(1200, hz * 1.96) - 620) * open, 260 - 150 * open, rate)
      f2.tune(2950 - 250 * open, 300, rate)
      f3.tune(4400, 500, rate)
    }
    const step = hz / rate
    phase += step
    const turn = Math.floor(phase)
    const p = phase - turn
    // A sawtooth with its corner rounded, which keeps it free of false tones.
    let buzz = 2 * p - 1
    if (p < step) buzz -= -((p / step - 1) ** 2)
    else if (p > 1 - step) buzz -= ((p - 1) / step + 1) ** 2
    // A growl is every second beat of the throat being weaker.
    buzz *= 1 - (turn % 2) * 0.55 * rough
    dull += (buzz - dull) * Math.min(1, (2 * Math.PI * 1700) / rate)
    const air = (random() * 2 - 1) * breath * (0.3 + open)
    const x = dull + air
    const beat = roll ? 1 - roll * (0.5 + 0.5 * Math.cos(2 * Math.PI * 27 * t)) * (1 - u * 0.5) : 1
    const swell = Math.min(1, t / 0.035) * Math.min(1, ((1 - u) * time) / 0.14) ** 1.5
    data[i] = (f1.pass(x) + f2.pass(x) * 0.55 + f3.pass(x) * 0.4 * open) * (0.13 + 0.87 * open ** 1.4) * beat * swell
  }
  return level(data, 0.9)
}

// Two breaths of purring that join up into a loop: out, then in, about 26 soft
// knocks a second. Phones cannot play the lowest part, so the chest rings above it.
export function hum(rate, random = Math.random) {
  const length = Math.round(2.6 * rate)
  const data = new Float32Array(length)
  const beats = 66
  for (let n = 0; n < beats; n++) {
    const u = n / beats
    const out = u < 0.56
    const part = out ? u / 0.56 : (u - 0.56) / 0.44
    const loud = (0.25 + 0.75 * Math.sin(Math.PI * part) ** 0.7) * (out ? 1 : 0.62) * (0.85 + random() * 0.3)
    const from = Math.round(((n + (random() - 0.5) * 0.16) / beats) * length) + length
    const lift = (out ? 1 : 1.18) * (0.97 + random() * 0.06)
    let soft = 0
    for (let i = 0; i < rate * 0.036; i++) {
      const t = i / rate
      soft += (random() * 2 - 1 - soft) * 0.12
      const fade = Math.min(1, t / 0.003) * Math.exp(-t * 105)
      const body = Math.sin(2 * Math.PI * 118 * lift * t) + 0.8 * Math.sin(2 * Math.PI * 265 * lift * t) + 0.42 * Math.sin(2 * Math.PI * 540 * lift * t)
      data[(from + i) % length] += (body * 0.5 + soft * 1.6) * fade * loud
    }
  }
  return level(data, 0.9)
}

// Plays into a page that somebody has touched. Before that, browsers keep quiet
// and so does Cheese.
export function createVoice(Audio = window.AudioContext || window.webkitAudioContext) {
  let ctx, saying, purring, rest
  const fill = (data) => {
    const buffer = ctx.createBuffer(1, data.length, ctx.sampleRate)
    buffer.getChannelData(0).set(data)
    const source = ctx.createBufferSource()
    const gain = ctx.createGain()
    source.buffer = buffer
    source.connect(gain).connect(ctx.destination)
    return { source, gain: gain.gain }
  }
  // The sound card sleeps again soon after the last sound.
  const until = (seconds) => {
    clearTimeout(rest)
    rest = setTimeout(() => ctx.suspend().catch(() => {}), seconds * 1000 + 2500)
  }
  const heard = () => {
    if (!ctx || document.hidden) return false
    if (ctx.state !== 'running') ctx.resume().catch(() => {})
    return true
  }
  return {
    // Call this from a real press, or browsers will not allow any sound.
    wake() {
      if (!Audio) return
      try {
        ctx ??= new Audio()
        heard()
        until(3)
      } catch {}
    },
    say(name, loud = 1) {
      if (!heard()) return
      const now = ctx.currentTime
      // One mouth, one call.
      saying?.gain.setTargetAtTime(0, now, 0.02)
      const data = sing(name, ctx.sampleRate)
      const call = (saying = fill(data))
      call.gain.value = 0.3 * loud
      call.source.start(now + 0.01)
      call.source.onended = () => {
        call.source.disconnect()
        if (saying === call) saying = null
      }
      until(Math.max(data.length / ctx.sampleRate, purring ? 2 : 0))
    },
    // Purrs for this long. Asking again while it lasts goes on without a break.
    purr(seconds) {
      if (!heard()) return
      const now = ctx.currentTime
      if (!purring) {
        purring = fill(hum(ctx.sampleRate))
        purring.source.loop = true
        purring.gain.value = 0
        purring.source.start()
      }
      const { source, gain } = purring
      gain.cancelScheduledValues(now)
      gain.setTargetAtTime(0.42, now, 0.12)
      gain.setTargetAtTime(0, now + seconds, 0.16)
      clearTimeout(purring.end)
      purring.end = setTimeout(() => {
        source.stop()
        source.disconnect()
        purring = null
      }, seconds * 1000 + 900)
      until(seconds + 1)
    },
  }
}
