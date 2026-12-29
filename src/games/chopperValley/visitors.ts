import type { Appearance } from './cast.ts'
import { seasonLength } from './summerCalendar.ts'

// Each booking replaces one occupant, including their room, pitch and car.
// Keep a stable identity on a second visit, even after another guest has stayed.
export type Lodging = 'sylvie' | 'robin' | 'lou' | 'doug'
function guest(lodging: Lodging, name: string, job: string, jacket: number,
  build: Lodging, hairStyle: Appearance['hairStyle'], skin: number, hair: number) {
  return { lodging, name, job, jacket, build, hairStyle, skin, hair }
}
export const visitors = {
  iris: guest('sylvie', 'Iris Holt', 'Watercolour painter', 0xe0b430, 'robin', 'bob', 0xd49970, 0x703728),
  cal: guest('robin', 'Cal Holt', 'Angler', 0x306889, 'lou', 'crop', 0xcd8758, 0xb8ae98),
  noa: guest('sylvie', 'Noa Patel', 'Train enthusiast', 0x4a9273, 'doug', 'quiff', 0x995936, 0x201b1c),
  ellis: guest('robin', 'Ellis Bain', 'Sound recordist', 0x944367, 'robin', 'bun', 0x784126, 0x231d20),
  mina: guest('sylvie', 'Mina Cho', 'Trail runner', 0x297f9c, 'sylvie', 'braid', 0xe2ad83, 0x312328),
  abe: guest('sylvie', 'Abe Wright', 'Retired postman', 0x925130, 'lou', 'receding', 0x945632, 0xbdb8a9),
  ivy: guest('robin', 'Ivy Wright', 'Visiting family', 0x669037, 'sylvie', 'coils', 0x8b4928, 0x39251e),
  ed: guest('robin', 'Ed Wu', 'Ornithologist', 0xd5a540, 'doug', 'crop', 0xe3ae81, 0x3a3026),
  lara: guest('sylvie', 'Lara Bell', 'Visiting family', 0xb54565, 'sylvie', 'puff', 0x955432, 0x26171c),
  ben: guest('robin', 'Ben Bell', 'Visiting family', 0x347463, 'doug', 'coils', 0x824024, 0x24181a),
  ada: guest('sylvie', 'Ada King', 'Geologist', 0x6460a2, 'robin', 'plaits', 0xf2b98c, 0x903820),
  ravi: guest('robin', 'Ravi Shah', 'Canoeist', 0xd64933, 'lou', 'quiff', 0x915537, 0x291c20),
  lena: guest('sylvie', 'Lena Costa', 'Wedding guest', 0x54a69f, 'robin', 'bun', 0xd59664, 0x42211d),
  gus: guest('robin', 'Gus Costa', 'Wedding guest', 0x415a86, 'doug', 'receding', 0xb77451, 0x706458),
  tom: guest('sylvie', 'Tom Hsu', 'Photographer', 0xae6727, 'lou', 'crop', 0xe1a377, 0x251820),
  ines: guest('robin', 'Ines Roy', 'Botanist', 0x698436, 'sylvie', 'bob', 0xce835b, 0x341d19),
  hana: guest('sylvie', 'Hana Park', 'Visiting family', 0xc45132, 'robin', 'pony', 0xe4a57a, 0x1d2021),
  owen: guest('robin', 'Owen Hill', 'Map collector', 0x4a6891, 'lou', 'quiff', 0xdba579, 0x823d28),
  zed: guest('robin', 'Zed Fisher', 'Kayaker', 0xe6bf47, 'doug', 'coils', 0x753f26, 0x261e20),
  vera: guest('sylvie', 'Vera Boyd', 'Retired mill hand', 0x316d79, 'sylvie', 'bun', 0xb27649, 0xb3aca6),
  omar: guest('robin', 'Omar Said', 'Stargazer', 0x634192, 'lou', 'crop', 0xa5643d, 0x251c17),
  mae: guest('sylvie', 'Mae Quinn', 'Fiddler', 0xcc7736, 'sylvie', 'plaits', 0xe9b185, 0x984421),
  pip: guest('robin', 'Pip Quinn', 'Guitarist', 0x469055, 'robin', 'bob', 0xe0a57a, 0x623627),
  beck: guest('doug', 'Beck Shaw', 'Canyon photographer', 0x358486, 'robin', 'crop', 0x95502d, 0x30191a),
  nell: guest('lou', 'Nell Brooks', 'Fly fisher', 0x9a566d, 'sylvie', 'braid', 0xe2a37b, 0x865337),
  sam: guest('lou', 'Sam Webb', 'Trail runner', 0xbc442f, 'doug', 'quiff', 0x994827, 0x251d19),
  bea: guest('doug', 'Bea Long', 'Caver', 0x7379bc, 'robin', 'puff', 0x723620, 0x261519),
  pat: guest('lou', 'Pat Reid', 'Hiker', 0xdfaa41, 'lou', 'receding', 0xcd9168, 0xb3a593),
}
export type VisitorId = keyof typeof visitors
export const isVisitor = (id: string): id is VisitorId => Object.hasOwn(visitors, id)
export const guestId = (id: string) => isVisitor(id) || id === 'sylvie' || id === 'robin' || id === 'lou' || id === 'doug'

// Last day at each address, including the final day's jobs. Rooms 11
// and 12 change together. Campers keep independent reservations.
const stays: Record<Lodging, [number, VisitorId | Lodging][]> = {
  sylvie: [[11,'sylvie'], [17,'iris'], [20,'noa'], [27,'mina'], [30,'abe'], [33,'sylvie'],
    [37,'lara'], [40,'ada'], [44,'lena'], [48,'tom'], [51,'hana'], [54,'sylvie'], [57,'vera'], [60,'mae']],
  robin: [[11,'robin'], [17,'cal'], [20,'ellis'], [27,'robin'], [30,'ivy'], [33,'ed'],
    [37,'ben'], [40,'ravi'], [44,'gus'], [48,'ines'], [51,'owen'], [54,'zed'], [57,'omar'], [60,'pip']],
  lou: [[16,'lou'], [28,'nell'], [32,'lou'], [38,'sam'], [44,'lou'], [48,'pat'], [56,'nell'], [60,'pat']],
  doug: [[11,'doug'], [19,'beck'], [32,'doug'], [38,'bea'], [46,'doug'], [51,'beck'], [56,'doug'], [60,'bea']],
}
export function occupant(id: string, day: number) {
  if (day < 1 || day > seasonLength || !Object.hasOwn(stays, id)) return id
  return stays[id as Lodging].find(([last]) => day <= last)![1]
}

// Give a returning party another chance to write after checking out.
// In the rotating winter calendar the four familiar guests stay a week.
export function checkout(id: string, day: number) {
  if (day > seasonLength) return seasonLength + 7 * Math.ceil((day - seasonLength) / 7)
  const room = isVisitor(id) ? visitors[id].lodging : id as Lodging
  return stays[room]?.find(([last]) => day <= last)?.[0] ?? day
}

// Missions and appointments can only use guests while their room or
// campsite is occupied by them. Regular residents are always available.
export function presentOn(id: string, date: number) {
  if (id === 'eddie') return date === 29 || date === 30
  return occupant(isVisitor(id) ? visitors[id].lodging : id, date) === id
}
