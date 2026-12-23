import { mount } from './main.mjs'
const saveKey = 'seoul-rooftops-best-score-v3'
const clothingKey = 'seoul-rooftops-cheese-scarf-v1'
const lessonKey = 'seoul-rooftops-controls-v1'
let record,
  outfit,
  novice = true
try {
  record = Number(localStorage.getItem(saveKey))
  outfit = localStorage.getItem(clothingKey)
  // Anyone with a score has already found the jump button.
  novice = !record && !localStorage.getItem(lessonKey)
} catch {}
const app = mount({
  onLeave: () => window.leaveCheese?.(),
  record,
  outfit,
  novice,
  onLearned: () => {
    try {
      localStorage.setItem(lessonKey, '1')
    } catch {}
  },
  onBest: (value) => {
    try {
      const other = Number(localStorage.getItem(saveKey))
      if (Number.isSafeInteger(other) && other > value) app.setBest(other)
      else localStorage.setItem(saveKey, String(value))
    } catch {}
  },
  onOutfit: (value) => {
    try {
      localStorage.setItem(clothingKey, value)
    } catch {}
  },
})
window.addEventListener('storage', (event) => {
  if (event.key === saveKey) app.setBest(Number(event.newValue))
})
export default app
