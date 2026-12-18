import type { Structure } from './region'

export const houses = [
  'cottage',
  'bungalow',
  'ranch',
  'duplex',
  'terrace',
  'villa',
  'chalet',
  'farmhouse',
  'craftsman',
  'modern',
] as const
export const flats = ['walkup', 'gallery', 'courtyard', 'maisonette', 'garden'] as const
export const shops = ['bakery', 'grocer', 'pharmacy', 'hardware', 'florist'] as const
export type TownDesign =
  | (typeof houses)[number]
  | (typeof flats)[number]
  | (typeof shops)[number]
  | 'hospital'
  | 'clinic'
  | 'school'
  | 'schoolHall'
  | 'pub'
  | 'gas'

// Anchor the civic institutions and the specialist market stalls to their
// street and door, so a bend or realignment in Studio takes them along.
const anchors: Record<string, TownDesign> = {
  '100:823': 'school',
  '102:916': 'schoolHall',
  '15:177': 'gas', // junction with the road to West Locks
  '6:172': 'pub', // south landing, across from the bridge workers' flats
  '16:132': 'florist',
  '21:89': 'bakery',
  '22:207': 'grocer',
  '23:79': 'hardware',
  '102:329': 'pharmacy',
  '1:1721': 'pharmacy',
  '1:1707': 'florist',
  '1:93': 'grocer',
  '101:91': 'bakery',
  '101:93': 'hardware',
  '101:179': 'grocer',
  '101:269': 'florist',
  '6:183': 'bakery',
  '6:266': 'grocer',
  '6:763': 'hardware',
  '6:857': 'florist',
  '6:923': 'pharmacy',
  '7:1241': 'hardware',
  '8:291': 'grocer',
  '29:1014': 'hardware',
  '29:760': 'grocer',
  '29:1772': 'bakery',
  '103:427': 'hardware',
  '103:786': 'grocer',
  '103:1034': 'bakery',
  '105:135': 'grocer',
  '105:247': 'bakery',
  '105:341': 'florist',
  '105:86': 'hardware',
  '105:402': 'pharmacy',
  '174:585': 'bakery',
  '174:301': 'grocer',
  '174:391': 'pharmacy',
  '174:581': 'hardware',
}

export function designFor(b: Structure, street?: number, along?: number): TownDesign | undefined {
  const anchor = anchors[street + ':' + along]
  if (anchor && b.kind === (anchor === 'school' ? 'office' : 'shop')) return anchor
  const n = Math.round(Math.abs(b.x * 13 + b.y * 7))
  switch (b.kind) {
    case 'hospital':
      return b.y > 3500 ? 'clinic' : 'hospital'
    case 'shop':
      return shops[n % shops.length]
    case 'apartments':
      if (b.width >= 90) return 'courtyard'
      if (b.setback === undefined) return b.width > 75 ? 'gallery' : 'walkup'
      if (b.y > 4150 && b.width >= 80) return 'garden'
      return b.height >= 74 ? 'maisonette' : 'gallery'
    case 'house':
      if (b.width >= 100) return b.y > 3500 || b.x < 2000 ? 'farmhouse' : 'villa'
      if ((b.setback ?? 0) <= 23) return b.width < 79 ? 'terrace' : 'duplex'
      if (b.x > 5000 && b.y < 1500) return n % 2 ? 'modern' : 'chalet'
      if (b.width >= 90) return b.height < 75 ? 'ranch' : 'craftsman'
      return b.height < 70 ? 'cottage' : 'bungalow'
  }
}
