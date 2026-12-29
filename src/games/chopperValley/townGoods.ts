import { at } from './buildings/axes.ts'
import type { Lot } from './buildings/inventory.ts'
import { sill } from './buildings/rooms.ts'
import { walkAt } from './buildings/walking.ts'
import { favors, opened } from './community.ts'
import { mainStreet, riverside } from './district.ts'
import type { Flight } from './flight.ts'
import type { Mesh, LiveMesh } from './geometry.ts'
import { homeLot } from './home.ts'
import { lettering } from './lettering.ts'
import { profileFor } from './residents.ts'
import { reputation } from './reputation.ts'
import { party } from './story/schema.ts'

const cream = 0xffefd3, teal = 0x176659, blue = 0x318ba8, scarlet = 0xd44024, iron = 0x252e3e

function nightShift(m: Mesh) {
  m.cone(0, 0, 0, .095, .11, .16, cream, 10)
  m.cone(0, 0, .16, .116, .116, .021, 0x23528a, 10)
  m.cone(0, 0, .181, .093, .093, .006, 0x532d18, 10)
  for (const s of [-1, 1]) {
    m.box(-.052, s * .102 - .006, .072, .104, .012, .033, scarlet)
    m.box(-.016, s * .104 - .006, .035, .032, .012, .107, scarlet)
  }
  m.tube([.09, 0, .037], [.169, 0, .068], .019, cream, 6)
  m.tube([.169, 0, .068], [.164, 0, .126], .019, cream, 6)
  m.tube([.164, 0, .126], [.09, 0, .138], .019, cream, 6)
}

// Val's lobby photograph. A white blaze, one bent ear and the orange
// collar, under glass on the coffee table in either of the two homes.
function portrait(m: Mesh) {
  const frame = [
    '.............',
    '..##.....##..',
    '.####...####.',
    '.#p###w###p#.',
    '.####www####.',
    '..##w#w#w##..',
    '..#wwwwwww#..',
    '...ww###ww...',
    '...wwp#pww...',
    '..rrwwwwwrr..',
    '.w#rrrrrrr#w.',
    'ww##wwyww##ww',
  ]
  const palette: Record<string, number> = { '.': 0x64aa9f, '#': 0x222637, p: 0xce7054, w: 0xfff5da, r: 0xe6591a, y: 0xffcf5a }
  m.box(-.237, -.217, 0, .474, .434, .044, 0x873d22)
  m.sheet(-.209, -.191, .045, .418, .382, 0xffddb0)
  for (const [row, line] of frame.entries()) {
    for (let x = 0; x < line.length; x++)
      m.sheet((x - 6.5) * .027, (row - 6) * .027, .048, .027, .027, palette[line[x]])
  }
}

function slip(m: Mesh, corrected: boolean) {
  m.box(-.3, -.205, 0, .6, .41, .027, cream)
  m.sheet(-.26, -.181, .029, .52, .362, 0x9eba85)
  m.sheet(.05, -.181, .032, .054, .25, blue)
  m.sheet(-.256, .026, .034, .36, .054, blue)
  if (corrected) {
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5, b = (i + 1) * Math.PI / 5
      m.tube([.061 + Math.cos(a) * .14, .035 + Math.sin(a) * .084, .046],
        [.061 + Math.cos(b) * .14, .035 + Math.sin(b) * .084, .046], .012, scarlet, 4)
    }
    m.tube([.184, .184, .048], [.27, -.18, .048], .018, scarlet, 6)
  }
}

function deskRack(m: Mesh, maps: boolean) {
  m.box(-.212, -.133, 0, .424, .26, .06, 0x7a472e)
  m.box(-.203, -.123, .06, .406, .04, maps ? .43 : .21, 0x7a472e)
  for (const i of [-1, 1]) {
    const x = i * .096
    m.box(x - .088, -.08, .06, .176, .14, maps ? .402 : .205, cream)
    m.box(x - .088, .057, .198, .176, .011, maps ? .26 : .068, teal)
    if (maps) {
      m.box(x - .074, .068, .225, .148, .011, .124, 0xb4cc93)
      m.box(x - .016, .079, .225, .034, .01, .124, blue)
      m.box(x - .068, .068, .412, .136, .012, .025, cream)
      m.box(x - .054, .069, .37, .108, .013, .016, 0xffbf33)
    }
  }
  m.box(-.208, .075, .06, .416, .043, .13, 0xb76431)
  at(m, 0, .122, .086, Math.PI, () => lettering(m, maps ? 'MAPS' : 'FLY', 0, 0, 0, .012, cream))
}

function breakfastBag(m: Mesh, name: string) {
  m.box(-.156, -.1, 0, .312, .2, .325, 0xe5a657)
  m.box(-.17, -.112, .305, .34, .224, .05, 0xf4bd72)
  m.box(-.15, -.105, .09, .3, .216, .125, cream)
  m.box(-.032, -.12, .295, .064, .238, .065, scarlet)
  const label = name.toUpperCase().replace(/[^A-Z]/g, ' ')
  at(m, 0, .114, .119, Math.PI, () => lettering(m, label, 0, 0, 0, Math.min(.01, .048 / name.length), 0x543523))
}

// A separate deck oven on the existing masonry base. The aisle between
// the bake table, the pantry and the kitchen door stays the same width.
function secondOven(m: Mesh) {
  m.box(-.7, -.496, 0, 1.4, .992, .709, 0x295f56)
  m.box(-.72, -.51, .709, 1.44, 1.02, .044, 0xced9ca)
  m.box(-.635, .495, .076, 1.27, .026, .489, iron)
  m.box(-.582, .517, .133, 1.164, .01, .338, 0x9d4220)
  m.box(-.49, .53, .494, .98, .073, .064, 0xe2bb6b)
  for (const x of [-.46, -.23, 0, .23, .46]) {
    m.tube([x, .541, .24], [x, .541, .29], .092, 0xffbc50, 7)
    m.cone(x, .546, .622, .038, .039, .055, cream, 8)
  }
  m.box(.19, -.24, .75, .434, .494, .038, 0x967454)
  for (let i = 0; i < 3; i++) m.tube([.26 + i * .14, -.168, .824], [.26 + i * .14, .172, .824], .068, 0xe68a31, 7)
}

// Bake only the visible interior. Keys are bounded by the two homes,
// the finite visitor roster and each shop's small set of improvements.
const stock = new Map<string, Float32Array>()
export function townGoods(m: LiveMesh, f: Flight, lot: Lot, Model: typeof Mesh) {
  const day = f.day, s = day?.morning.season
  if (!day?.shift || !s) return
  const items = () => walkAt(lot, day)(0).floor.props
  function show(key: string, draw: (model: Mesh) => void) {
    let vertices = stock.get(key)
    if (!vertices) {
      const model = new Model()
      model.material = 8
      at(model, lot.x, lot.y, lot.z + sill, lot.turn, () => draw(model))
      vertices = new Float32Array(model.data)
      stock.set(key, vertices)
    }
    m.appendWorld(vertices)
  }
  if (lot === homeLot(day)) {
    const shown = favors(day).displayed
    if (shown?.includes('mug')) show('mug-' + lot.id, model => {
      const p = items().find(item => item.item === 'charts')!
      at(model, p.x, p.y, .77, p.turn * Math.PI / 2, () =>
        at(model, -.72, .195, 0, -.2, () => nightShift(model)))
    })
    if (shown?.includes('portrait')) show('portrait-' + lot.id, model => {
      const p = items().find(item => item.item === 'lowTable')!
      at(model, p.x - .132, p.y, .49, -.13, () => portrait(model))
    })
  } else if (lot === mainStreet.hotel.lot) {
    const maps = opened(s, 'maps')
    if (maps || reputation(s) >= 8) show(maps ? 'rack' : 'cards', model => {
      const desk = items().find(p => p.item === 'ledger')!
      at(model, desk.x - .647, desk.y, 1.003, -.11, () => deskRack(model, maps))
    })
    const guests = day.jobs.find(j => j.referral === 'breakfast' && !j.closed && !j.paid && !j.aboard)
    if (guests?.terms) {
      const names = party(guests.terms).map(id => profileFor(id).name.split(' ')[0])
      show('bags-' + names.join(), model => {
        const bench = items().find(p => p.item === 'luggage')!
        at(model, bench.x, bench.y, .7, 0, () => {
          model.box(-.48, -.232, 0, .96, .464, .044, 0x8c482d)
          names.forEach((name, i) => at(model, (i - (names.length - 1) / 2) * .325, 0, .044, 0, () => breakfastBag(model, name)))
        })
      })
    }
  } else if (lot === mainStreet.bakery.lot && opened(s, 'oven')) show('oven', model => {
    const oven = items().find(p => p.item === 'oven')!
    at(model, oven.x, oven.y, 1.648, 0, () => secondOven(model))
  })
  else if (lot === mainStreet.hardware.lot && day.morning.number >= 25) {
    const red = !!s.keepsakes?.mapCorrection || favors(day).map === 'corrected'
    show(red ? 'marked' : 'sheet', model => {
      const desk = items().find(p => p.item === 'counter')!
      at(model, desk.x + .136, desk.y + .42, 1.035, Math.PI / 2, () => slip(model, red))
    })
  } else if (lot === riverside.wharf.lot && favors(day).map === 'corrected') show('office', model => {
    const table = items().find(p => p.item === 'ledger')!
    at(model, table.x - .64, table.y, 1.01, Math.PI / 2, () => slip(model, true))
  })
}
