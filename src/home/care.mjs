import './treats.mjs'
import { muted } from '../mute.mjs'
import { volumeControl } from '../volume.mjs'
import { createVoice } from '../voice.mjs'

// Home interactions are loaded independently of the GPU and game bundles.
// Keep a silent visit free of audio downloads and AudioContexts.
window.cheeseCare = (home, files, onTail) => {
  const header = home.querySelector('header')
  let voice
  const stock = () => {
    if (!muted()) voice ??= createVoice(files)
  }
  const controls = volumeControl(home.querySelector('.sound'), (toggle) => {
    if (muted()) return voice?.hush()
    stock()
    voice.wake()
    if (toggle) voice.say()
  })
  function hear(e) {
    if (e.type === 'keydown' && !['Enter', 'Space'].includes(e.code)) return
    if (home.hidden || muted() || e.target.closest?.('.cheese-audio') || !(onTail() || header.contains(e.target)))
      return
    stock()
    voice.wake()
  }
  for (const name of ['pointerup', 'keydown']) window.addEventListener(name, hear, true)
  return {
    stock,
    hear,
    show: controls.show,
    interrupt() {
      controls.close()
      voice?.interrupt()
    },
    purr: (seconds) => voice?.purr(seconds),
    say: (how) => voice?.say(how),
    eat: (kind) => voice?.eat(kind),
  }
}
