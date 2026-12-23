import { tankLitres } from './aircraft.ts'
import type { Morning } from './daybook.ts'
import { validSeason } from './season.ts'
import { preview } from './story/preview.ts'

export const saveKey = 'chopper-valley:blackwood:day:2'

export function validMorning(m: Morning) {
  return (
    m &&
    Number.isSafeInteger(m.number) &&
    m.number > 0 &&
    Number.isSafeInteger(m.balance) &&
    (!m.season || validSeason(m.season, m.number)) &&
    m.aircraft &&
    [m.aircraft.x, m.aircraft.y, m.aircraft.z, m.aircraft.yaw, m.aircraft.fuel].every(Number.isFinite) &&
    m.aircraft.fuel >= 0 &&
    m.aircraft.fuel <= tankLitres
  )
}

// Keep the exact save shown on the title for the cross-tab check on confirmation.
export function savedGame() {
  if (preview) return
  try {
    const store = localStorage
    const current = store.getItem(saveKey)
    if (!current) return
    const save = JSON.parse(current) as { morning: Morning; state?: { day?: { shift?: { final?: unknown } } } } | null
    if (save && validMorning(save.morning)) {
      return { number: save.morning.number, season: !!save.morning.season, ended: !!save.state?.day?.shift?.final, current, store }
    }
  } catch {
    /* Storage may be disabled in this browser. */
  }
}

export type SavedGame = NonNullable<ReturnType<typeof savedGame>>
