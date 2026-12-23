// One switch for all sound, shared by the link page and the game.
const key = 'cheese-sound-v1'
export function muted() {
  if (window.cheeseMuted === undefined) {
    window.cheeseMuted = false
    try {
      window.cheeseMuted = localStorage.getItem(key) === 'off'
    } catch {}
  }
  return window.cheeseMuted
}
export function mute(value) {
  window.cheeseMuted = value
  try {
    localStorage.setItem(key, value ? 'off' : 'on')
  } catch {}
}
