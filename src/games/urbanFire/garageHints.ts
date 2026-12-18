// Learning to use any bay carries across Arcade and The Crossing. Keep this
// separate from campaign progress so a fresh deployment doesn't reset it.
const key = 'urban-fire:garage-used'
let learned = false

export function syncGarageHints(s: { garageHints: boolean }) {
  if (learned) {
    s.garageHints = false
    return
  }
  try {
    if (!s.garageHints) localStorage.setItem(key, '1')
    else s.garageHints = localStorage.getItem(key) !== '1'
  } catch {
    // Remember the lesson for this page even without browser storage.
  }
  learned = !s.garageHints
}
