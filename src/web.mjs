import { mount } from './main.mjs'
const saveKey = 'seoul-rooftops-best-score-v3'
const clothingKey = 'seoul-rooftops-cheese-scarf-v1'
let record, outfit
try {
  record = Number(localStorage.getItem(saveKey))
  outfit = localStorage.getItem(clothingKey)
} catch {}
const app = mount({
  record,
  outfit,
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
