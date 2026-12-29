import { at } from './buildings/axes.ts'
import { favors } from './community.ts'
import type { Flight } from './flight.ts'
import type { Mesh } from './geometry.ts'
import { suv } from './motorPool.ts'

const cream = 0xffefd3, teal = 0x176659, blue = 0x318ba8, scarlet = 0xd44024, iron = 0x252e3e

export function cockpitMap(m: Mesh) {
  const place = m.transform
  m.transform = ([x, y, z]) => place([1.398 + y, x - .33, -.037 - .37 * y + .16 * x + z])
  m.box(-.13, -.137, 0, .26, .274, .013, cream)
  m.sheet(-.115, -.124, .015, .23, .248, 0x9fbe83)
  m.sheet(.05, -.12, .018, .025, .167, blue)
  m.sheet(-.112, .024, .018, .185, .023, blue)
  m.sheet(-.116, .082, .021, .232, .041, teal)
  m.sheet(.01, -.12, .022, .008, .24, cream)
  m.sheet(-.04, -.029, .024, .084, .011, scarlet)
  m.transform = place
}

// The cartons share the roof rack with Ruth's panels. Keep the tailgate
// free for the day's ordinary freight, fuel hose and rescue equipment.
export function deliveryLoad(m: Mesh, f: Flight) {
  const day = f.day
  if (!day?.shift) return
  const w = favors(day)
  const maps = day.morning.season?.town?.builds.maps
  const oven = day.morning.season?.town?.builds.oven
  const boxes = !maps?.opened && maps && (w.boxes === 'loaded' ? 2 : w.boxes === 'hotel' ? 1 : 0)
  const crate = !oven?.opened && oven && w.crate === 'loaded'
  if (!boxes && !crate) return
  at(m, -.8, 0, suv.roof + .018, 0, () => {
    for (const x of [-.64, .68]) m.box(x, -.73, -.04, .067, 1.46, .075, iron)
    m.box(-1, -.674, .035, 2, 1.348, .036, 0x846143)
    if (crate) {
      m.box(-.92, -.62, .073, 1.19, 1.24, .452, 0xb6763d)
      for (const x of [-.92, -.393, .18]) m.box(x, -.648, .08, .082, 1.296, .484, 0xefbb70)
      for (const x of [-.74, .047]) m.box(x, -.664, .01, .067, 1.328, .561, 0x963927)
      m.sheet(-.642, -.22, .532, .22, .44, cream)
    }
    for (let i = 0; i < (boxes || 0); i++) {
      const x = crate ? .62 : .34 - i * .71
      const base = crate ? i * .45 : 0
      at(m, 0, 0, base, 0, () => {
        m.box(x - .284, -.456, .073, .568, .912, .36, 0xe3ab5a)
        m.box(x - .3, -.48, .366, .6, .96, .091, 0xfbce8d)
        m.box(x - .044, -.492, .02, .088, .984, .445, teal)
        m.sheet(x + .071, -.12, .463, .182, .23, cream)
      })
    }
  })
}
