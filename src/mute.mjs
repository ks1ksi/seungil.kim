// The profile and the game are separate bundles in the same window.
// Keep the setting in memory too, for private windows that refuse storage.
const switchKey = 'cheese-sound-v1'
const levelKey = 'cheese-volume-v1'
function read(key) {
  try {
    return localStorage.getItem(key)
  } catch {}
}
export function muted() {
  return (window.cheeseMuted ??= read(switchKey) === 'off')
}
export function volume() {
  if (window.cheeseVolume === undefined) {
    const n = Number(read(levelKey))
    window.cheeseVolume = Number.isInteger(n) && n > 0 && n <= 100 ? n : 100
  }
  return window.cheeseVolume
}
export function saveSound() {
  try {
    localStorage.setItem(levelKey, String(volume()))
    localStorage.setItem(switchKey, muted() ? 'off' : 'on')
  } catch {}
}
export function mute(value) {
  window.cheeseMuted = value
  saveSound()
}
// Zero mutes without overwriting the last audible setting. Save once at
// the end of a drag so slider input never writes to storage per pixel.
export function setVolume(value) {
  if (!Number.isFinite(value)) return
  const level = Math.max(0, Math.min(100, Math.round(value)))
  window.cheeseMuted = !level
  if (level) window.cheeseVolume = level
}
