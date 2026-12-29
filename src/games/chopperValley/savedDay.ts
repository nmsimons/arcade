import { valleyProgress } from './progress.ts'
import { tankLitres } from './aircraft.ts'
import type { Morning } from './daybook.ts'
import { validSeason } from './savedSeason.ts'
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
    m.aircraft.fuel <= tankLitres &&
    (!m.arriving || (m.number === 1 && !!m.season && (m.arriving === 'road' || m.arriving === 'flight')))
  )
}

type SavedMornings = { morning?: Morning; state?: { day?: { morning?: Morning } }; stop?: true | { day?: { morning?: Morning } } }

// Each snapshot of a shift carries its own copy of the morning, without the
// photographs. One bad entry in the ledger must not cost the whole summer.
export function savedMornings(save: SavedMornings | null) {
  if (!save) return []
  const { postcard, keepsakes } = save.morning?.season ?? {}
  const copies = [save.state, save.stop === true ? undefined : save.stop].map(point => {
    const morning = point?.day?.morning
    return morning?.season ? { ...morning, season: { ...morning.season, ...(postcard && { postcard }), ...(keepsakes && { keepsakes }) } } : morning
  })
  return [save.morning, ...copies].map(morning => {
    try {
      return morning && validMorning(morning) ? morning : undefined
    } catch {
      return undefined
    }
  })
}

// Keep the exact save shown on the title for the cross-tab check on confirmation.
export function savedGame() {
  if (preview) return
  try {
    const store = valleyProgress()
    const current = store.getItem(saveKey)
    if (!current) return
    const save = JSON.parse(current) as SavedMornings & { state?: { day?: { shift?: { final?: unknown } } } } | null
    const morning = savedMornings(save).find(Boolean)
    if (save && morning) {
      return { number: morning.number, arriving: !!morning.arriving, season: !!morning.season, ended: !!save.state?.day?.shift?.final, current, store }
    }
  } catch {
    /* Storage may be disabled in this browser. */
  }
}

export type SavedGame = NonNullable<ReturnType<typeof savedGame>>
