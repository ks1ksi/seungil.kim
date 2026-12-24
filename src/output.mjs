import { muted, volume } from './mute.mjs'

// Test support before fetching recordings, even in embedded browsers.
export const audioContextType = () => window.AudioContext || window.webkitAudioContext

// All existing sounds in one AudioContext pass through this final fader.
// The slider never boosts the original mix. A rapid resume cancels the
// pending suspension and follows the current gain without a discontinuity.
export function createOutput(ctx) {
  const node = ctx.createGain()
  node.gain.value = 0
  node.connect(ctx.destination)
  let timer,
    target = 0
  function fade(value) {
    if (target === value) return
    target = value
    node.gain.setTargetAtTime(value, ctx.currentTime, 0.012)
  }
  function level() {
    fade(muted() ? 0 : volume() / 100)
  }
  return {
    node,
    level,
    start() {
      clearTimeout(timer)
      level()
      return ctx.resume?.() ?? Promise.resolve()
    },
    stop() {
      clearTimeout(timer)
      fade(0)
      timer = setTimeout(() => ctx.suspend().catch(() => {}), 85)
    },
  }
}
