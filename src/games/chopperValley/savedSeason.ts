import type { Summer } from './season.ts'
import { seasonLength } from './summerCalendar.ts'

// The title checks the ledger before it loads the map. The live daybook
// also looks up residents for job dialogue, so keep it out of this check.
export const purchasePrice = 1_200_000
export const tabLimit = 72_000

export function validSeason(s: Summer, day: number) {
  return s.version === 1 && [s.seed, s.owing, s.tab, s.invoices, s.worked, s.income, s.costs, s.rescued, s.prints, s.racks]
    .every(n => Number.isSafeInteger(n) && n >= 0) && s.owing <= purchasePrice && s.tab <= tabLimit &&
    (s.winterWeek === undefined || (s.winterWeek === true && day > seasonLength && day <= seasonLength + 7)) &&
    (s.hired !== undefined ? s.hired === true && day > seasonLength && !s.owned && s.owing === 0 :
     (s.owing === 0 && s.owned && Number.isInteger(s.owned) && s.owned > 0 && s.owned < day && s.owned <= seasonLength) ||
     (s.owing > 0 && !s.owned && day <= seasonLength))
}
