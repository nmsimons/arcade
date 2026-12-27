import { pilotName } from './pilotName.ts'
import { homeLot } from './home.ts'
import { tableLeaf, workbench, sandingTime } from './tableLeaf.ts'
import type { Lot } from './buildings/inventory.ts'
import { at, worldPoint } from './buildings/axes.ts'
import { walkAt } from './buildings/walking.ts'
import { sill } from './buildings/rooms.ts'
import type { LiveMesh, Mesh } from './geometry.ts'
import type { Flight } from './flight.ts'
import type { Day } from './daybook.ts'
import { lettering } from './lettering.ts'
import type { View } from './view.ts'

export function breakfastWaiting(day?: Day) {
  if (!day?.morning.season) return false
  return day.morning.number === 58 ? day.jobs.some(j => j.id === 'two-rolls' && j.paid) :
    day.morning.number <= 60 && !!day.morning.season.keepsakes?.roll
}

function table(lot: Lot) {
  const p = walkAt(lot)(0).floor.props.find(p => p.item === 'charts')!
  // The parcel sits on the folded chart, clear of the enamel mug.
  return { ...worldPoint(lot, p.x, p.y - .19), z: lot.z + sill + .8 }
}

const parcels = new Map<Lot, Float32Array>()
let crossword: Float32Array | undefined
function unpack(m: Mesh, lot: Lot) {
  const { x, y, z } = table(lot)
  m.material = 8
  at(m, x, y, z, lot.turn + .2, () => {
    m.sheet(-.15, -.13, .005, .293, .224, 0xfff0c4)
    for (const [row, mask] of [34, 8, 65, 0, 65, 8, 34].entries()) {
      for (let col = 0; col < 7; col++) {
        m.sheet(-.138 + col * .024, -.119 + row * .024, .008, .021, .021,
          mask & (1 << col) ? 0x362d2a : 0xc4b89b)
      }
      m.sheet(.05, -.119 + row * .024, .008, .078, .006, 0x705849)
    }
    // The one thing he could get out of the truck.
    m.tube([-.12, .074, .024], [.087, -.049, .024], .014, 0x167bad, 6)
    m.box(.057, -.06, .028, .043, .024, .027, 0xffffff)
  })
  return new Float32Array(m.data)
}

function paperBag(m: Mesh, lot: Lot) {
  const { x, y, z } = table(lot)
  m.material = 8
  at(m, x, y, z, .2, () => {
    const paper = 0xe0a55e, fold = 0xb36a39
    m.box(-.163, -.108, 0, .326, .216, .262, paper)
    m.box(-.166, -.112, .005, .332, .224, .033, fold)
    m.box(-.168, -.114, .235, .336, .228, .043, 0xffc478)
    m.box(-.15, -.096, .278, .3, .192, .006, 0x60381f)
    m.cone(0, 0, .284, .088, .095, .055, 0xba5921, 9, .89)
    m.cone(0, 0, .339, .095, .067, .052, 0xf4a344, 9, .89)
    for (const d of [-1, 0, 1]) m.tube([-.037, d*.031-.012, .389], [.037, d*.031+.012, .389], .009, 0xffdc8b, 5)
    m.box(-.116, -.114, .082, .232, .008, .098, 0xffedba)
    lettering(m, pilotName.toUpperCase(), 0, -.124, .105, .0105, 0x62351d)
    m.sheet(-.13, .13, .004, .26, .16, 0xffecc4)
    for (let i = 0; i < 3; i++) m.sheet(-.099, .16 + .034*i, .009, i === 2 ? .11 : .192, .009, 0x814428)
  })
  return new Float32Array(m.data)
}

export function fridge(lot: Lot) {
  const p = walkAt(lot)(0).floor.props.find(p => p.item === 'fridge' || p.item === 'icebox')!
  const small = p.item === 'icebox'
  return { ...worldPoint(lot, p.x, p.y), z: lot.z + sill + (small ? .32 : 1.38),
    turn: lot.turn + p.turn * Math.PI / 2, depth: (small ? p.w : p.d) / 2 }
}

const cards = new Map<Lot, Float32Array>()
function raceCard(m: Mesh, lot: Lot) {
  const { x, y, z, turn, depth } = fridge(lot)
  m.material = 8
  at(m, x, y, z, turn, () => {
    m.box(-.17, depth, 0, .34, .012, .22, 0xffedc5)
    m.box(-.17, depth + .012, .15, .34, .006, .07, 0x18726d)
    m.box(-.13, depth + .012, .09, .18, .006, .027, 0xc65b31)
    m.box(-.036, depth + .018, .18, .072, .025, .072, 0xfbbf49)
  })
  return new Float32Array(m.data)
}

export function kitchenTable(m: LiveMesh, f: Flight, Model: typeof Mesh) {
  const lot = homeLot(f.day)
  if (f.rooms?.cut?.lot !== lot) return
  const bench = workbench(f)
  if (bench) {
    const start = f.day?.shift?.sanding
    tableLeaf(m, bench, typeof start === 'number' ? f.time - start : start === 'done' ? sandingTime : 0)
  }
  if (f.day?.shift && f.day.morning.number <= 5 && !breakfastWaiting(f.day))
    m.appendWorld(crossword ??= unpack(new Model(), lot))
  if (f.day?.shift?.mina === 'pinned') {
    let card = cards.get(lot)
    if (!card) {
      card = raceCard(new Model(), lot)
      cards.set(lot, card)
    }
    m.appendWorld(card)
  }
  if (!breakfastWaiting(f.day)) return
  let parcel = parcels.get(lot)
  if (!parcel) {
    parcel = paperBag(new Model(), lot)
    parcels.set(lot, parcel)
  }
  m.appendWorld(parcel)
}

export function readKitchenNote(c: CanvasRenderingContext2D, f: Flight, v: View) {
  const lot = homeLot(f.day)
  if (f.rooms?.cut?.lot !== lot || f.conversation || f.pilot.mode !== 'walking' || f.pilot.travel.mode !== 'ground') return
  const distance = (p: { x: number; y: number }) => Math.hypot(f.pilot.x - p.x, f.pilot.y - p.y)
  const card = f.day?.shift?.mina === 'pinned' && distance(fridge(lot)) < 1.65
  if (!card && !breakfastWaiting(f.day)) return
  const p = card ? fridge(lot) : table(lot)
  const margin = (card ? 1.65 : 2.3) - distance(p)
  if (margin <= 0) return
  const s = Math.min(1, (v.w - 32) / 268, (v.h - 130) / 185)
  if (s < .48) return
  const left = v.project(p.x, p.y, p.z).x > .51 * v.w
  const fade = Math.min(1, margin / (card ? .25 : .55))
  c.save()
  c.globalAlpha = fade
  c.translate(left ? 18 : v.w - 274*s, Math.min(v.h * .31, 143) + (1 - fade) * 10)
  c.scale(s, s)
  c.rotate(left ? -.038 : .038)
  c.fillStyle = '#27180755'
  c.fillRect(3, 5, 252, 132)
  c.fillStyle = '#ffedc5'
  c.fillRect(0, 0, 252, 132)
  if (card) {
    c.fillStyle = '#17605c'
    c.fillRect(0, 0, 252, 36)
    c.fillStyle = '#fff5d7'
    c.textAlign = 'left'
    c.font = '800 14px system-ui, sans-serif'
    c.fillText('JUNE 14   /   RIDGE TRAIL RUN', 15, 23)
    c.fillStyle = '#ac4b28'
    c.font = '800 12px system-ui, sans-serif'
    c.fillText('LAST WATER STOP   ·   7 AM', 15, 57)
    c.fillStyle = '#493727'
    c.font = 'italic 17px Georgia, serif'
    c.fillText(f.day?.morning.season?.keepsakes?.ink ? 'Both of you in ink.' : 'You’re in pencil. Pepper’s in ink.', 15, 87, 222)
    c.fillText('Mina', 176, 113)
    c.restore()
    return
  }
  c.fillStyle = '#ac4b28'
  c.textAlign = 'left'
  c.font = '800 13px system-ui, sans-serif'
  c.fillText('FOR ' + pilotName.toUpperCase(), 18, 27)
  c.fillStyle = '#493727'
  c.font = 'italic 18px Georgia, serif'
  if (f.day?.morning.season?.keepsakes?.bread) {
    c.fillText('I got to sit with her', 18, 56, 216)
    c.fillText('till she fell asleep.', 18, 79, 216)
    c.fillText('June', 178, 112)
  } else {
    c.fillText('We saved you the end one.', 18, 56, 216)
    c.fillText('It has the most butter.', 18, 79, 216)
    c.fillText('Jo & June', 145, 112)
  }
  c.restore()
}
