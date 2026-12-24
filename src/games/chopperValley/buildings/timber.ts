import type { Mesh } from '../geometry.ts'
import type { Point } from '../flight.ts'
import { lettering } from '../lettering.ts'
import { roofing, siding } from '../finishes.ts'
import { depot, roofRise } from '../lostTimber.ts'
import { randomStream } from '../valley.ts'
import { at } from './axes.ts'
import { buildings, door, type Lot } from './inventory.ts'
import { insetWindow, wallFace } from './windows.ts'

const boards = [0x865543, 0x975c43, 0x875240, 0x825242, 0x945840]
const flaking = [0x47635b, 0x4b675b, 0x576e5d, 0x576960, 0x5e7068]
const tin = [0x67504a, 0x824932, 0x84503b, 0x505953, 0x716557, 0x554a3d]
const lintel = 0xb9a582, timber = 0x604738, nail = 0x3b342e
const sides = [-1, 1]

// Include every strap, batten and patch in the moving leaf. The doorway
// is cut from the siding by the same hinge survey as the occupied homes.
function plankDoor(m: Mesh) {
  const a = door.width / 2, h = door.height
  m.box(-a - .108, .015, -.11, door.width + .216, .12, h + .267, 0x9e8667)
  const start = m.data.length
  m.box(-a, .14, 0, door.width, .046, h, 0x3d3931)
  for (let i = 0; i < 6; i++) m.box(-a + .003 + .16 * i, .18, .024, .153, .028, h - .042, flaking[i % 5])
  for (const z of [.28, 1.74]) {
    m.box(-a + .016, .2, z, door.width - .032, .044, .135, 0x736050)
    m.box(-a + .017, .24, z + .042, .35, .027, .054, nail)
  }
  m.box(a - .16, .088, .94, .073, .207, .095, 0xaa7f42)
  m.hinge(start, [-a, .166, 0], 1)
}

// Corrugated sheets have gone missing. Short and peeled-back ends
// expose the darker roof boards and the independent rafters below.
function roof(m: Mesh, a: number, b: number, eaves: number, rise: number, rand: () => number) {
  const run = b + .43, span = a + .43, ridge = eaves + rise
  const h = (y: number) => ridge - rise * Math.abs(y) / run
  const strips = Math.ceil(span * 2 / .61), pitch = 2 * span / strips
  for (const s of sides) {
    m.vertex([s * a, -b, eaves], timber)
    m.vertex([s * a, b, eaves], timber)
    m.vertex([s * a, 0, ridge], timber)
    m.quad([s * a, -b, eaves], [s * a, -b, h(b)], [s * a, b, h(b)], [s * a, b, eaves], timber)
    for (let i = 0; i < strips; i++) {
      const x = -span + pitch * i, edge = x + pitch
      const bare = rand() < .21
      const end = s * (run - (bare ? .56 + .83 * rand() : .08 * rand()))
      const tip = bare ? rand() * .19 : 0
      const panel = (u: number, v: number, y: number, lift: number, color: number, curl = 0) => {
        m.quad([u, 0, ridge + lift], [v, 0, ridge + lift], [v, y, h(y) + lift + curl], [u, y, h(y) + lift], color)
      }
      m.material = 8
      panel(x, edge, s * (bare ? b + .03 : run - .03), 0, nail)
      m.tube([x, 0, ridge - .062], [x, s * run, eaves - .062], .071, timber, 5)
      m.material = roofing
      panel(x, edge - .009, end, .032, tin[Math.floor(rand() * tin.length)], tip)
      panel(x + .01, x + .034, end, .05, 0x493e32)
      if (!bare && rand() < .48) {
        const u = x + .08 + rand() * .25
        panel(u, u + .07 + rand() * .13, end * (.54 + rand() * .45), .041, 0x964b2b)
      }
    }
    m.material = 8
    // A broken bargeboard at the corner of the station.
    m.box(-span + .11, s * run - .043, eaves - .17, span * 1.78, .086, .168, timber)
  }
  m.tube([-span, 0, ridge + .023], [span - .86, 0, ridge + .023], .086, 0x49453c, 6)
}

export function timberHouse(m: Mesh, lot: Lot) {
  const { width, depth, eaves, windows = [] } = lot.envelope!
  const a = width / 2, b = depth / 2, stop = lot === depot
  const palette = stop ? boards : flaking
  const rand = randomStream(stop ? 157 : 913)
  at(m, lot.x, lot.y, lot.z, lot.turn, () => {
    const rows = stop ? 16 : 14
    const height = (eaves + .32) / rows
    m.material = 8
    m.sheet(-a, -b, -.32, width, depth, timber)
    m.sheet(-a, -b, eaves, width, depth, nail)
    for (const s of sides) {
      m.material = siding
      for (let i = 0; i < rows; i++) {
        const z = i * height - .32
        wallFace(m, windows, 0, s * b, s < 0 ? Math.PI : 0, z, width, height, palette[i % 5])
        wallFace(m, windows, s * a, 0, -s * Math.PI / 2, z, depth, height, palette[(i + 2) % 5])
      }
      m.material = 8
      at(m, 0, s * b, 0, s < 0 ? Math.PI : 0, () => {
        plankDoor(m)
        for (const edge of sides) {
          m.box(edge * a - .075, -.073, -.31, .15, .146, eaves + .4, timber)
          // Exposed patches of wood under the lowest courses of paint.
          for (let i = 0; i < 15; i++) {
            const x = .7 + rand() * (a - 1.25)
            const h = .022 + rand() * .082
            m.quad([x * edge, .005, i * .048], [(x + .35) * edge, .005, i * .048],
              [(x + .26) * edge, .005, i * .048 + h], [x * edge, .005, i * .048 + h], 0x665441)
          }
        }
      })
    }
    for (const pane of windows) at(m, pane.x, pane.y, 0, pane.turn, () => {
      insetWindow(m, pane, { trim: lintel, glass: 0x374441 })
      if (pane.x < 0 || !stop) {
        // A salvage plank across the middle still admits daylight.
        const tip = pane.w * .56, mid = pane.z + pane.h * .49, tilt = .102 * pane.h
        m.quad([-tip, .082, mid - tilt], [tip, .082, mid + tilt],
          [tip, .082, mid + tilt + .119], [-tip, .082, mid - tilt + .119], 0x856644)
        for (const s of sides) m.box(s * (pane.w / 2) - .015, .073, mid + s * tilt + .05, .03, .02, .03, nail)
      }
    })
    roof(m, a, b, eaves, roofRise(lot), rand)
    if (stop) {
      m.tube([-3.55, -1.68, 3.29], [-3.64, -1.66, 4.7], .14, 0x483933)
      // One mounting bolt has slipped. Let the name sag with the board.
      const place = m.transform
      m.transform = ([x, y, z]: Point) => place([x, y, z - x * .044])
      m.box(-2.46, b + .04, 2.34, 4.92, .14, .684, 0x38463a)
      at(m, 0, b + .194, 2.44, Math.PI, () => lettering(m, 'LOST TIMBER', 0, 0, 0, .094, 0xcfb788))
      m.transform = place
    }
  })
  m.material = 8
}

// Leave the worn path between the two doors. Under the leaks the
// floorboards have darkened and lost slivers along the grain.
export function timberInterior(m: Mesh, stop: boolean, w: number, d: number, cut: boolean) {
  const rand = randomStream(stop ? 318 : 214)
  const a = w / 2, b = d / 2, rows = Math.round(d / .28)
  const floor = [0x8c7358, 0x957c5b, 0x806953, 0x8a735c, 0x725d49, 0x837058]
  m.sheet(-a, -b, 0, w, d, 0x483b32)
  for (let i = 0; i < rows; i++) {
    const y = -b + i * d / rows, gap = i % 7 ? .012 : .039
    for (let x = -a; x < a;) {
      const length = Math.min(1.38 + rand() * 1.92, a - x)
      if (length > .02) m.sheet(x, y, .006, length - .018, d / rows - gap, floor[Math.floor(6 * rand())])
      if (rand() < .46) {
        m.vertex([x, y, .009], nail)
        m.vertex([x + length * .63, y + .03, .009], nail)
        m.vertex([x, y + .09, .009], nail)
      }
      x += length
    }
  }
  // Windblown litter and a few yellowed sheets from the ticket book.
  for (let i = 0; i < (stop ? 94 : 53); i++) {
    const x = (a - .25) * (rand() * 2 - 1), y = (b - .32) * (rand() * 2 - 1)
    const z = .011 + i * .00009
    at(m, x, y, z, rand() * 3, () => {
      if (stop && i % 13 === 0) {
        m.sheet(-.105, -.14, 0, .21, .28, 0xbca172)
        m.sheet(-.09, -.095, .0008, .18, .033, 0x855b3a)
      } else {
        m.sheet(-.08, 0, 0, .09 + rand() * .12, .024 + rand() * .038, i % 3 ? 0x5d4d31 : 0xb3843e)
      }
    })
  }
  if (stop) {
    // The grille has lost its glass. One end still carries the old sign.
    for (const y of [.34, 1.96]) m.box(1.29, y - .039, 1, .085, .078, 1.03, timber)
    m.box(1.26, .29, 1.81, .13, 1.74, .28, 0x37463c)
    at(m, 1.245, 1.16, 1.84, -Math.PI / 2, () => lettering(m, 'TICKETS', 0, 0, 0, .043, 0xcdb07c))
    if (!cut) at(m, -1.96, -b + .154, 1.6, Math.PI, () => {
      m.box(-1.06, -.042, -.58, 2.12, .073, 1.16, 0x3c4136)
      lettering(m, 'RIVERSIDE', 0, -.05, .18, .045, 0xcdaa6c)
      lettering(m, '8.15   4.30', 0, -.05, -.31, .043, 0xb1a88c)
    })
  } else {
    // A buckled rail and one ragged towel remain on the changing hooks.
    m.tube([a - .19, -.07, 1.65], [a - .27, 1.52, 1.43], .052, timber, 5)
    for (let j = 0; j < 4; j++) {
      const y = .08 + .41 * j
      m.tube([a - .21 - .02 * j, y, 1.62 - .056 * j], [a - .42, y, 1.65 - .056 * j], .022, nail, 5)
    }
    for (let i = 0; i < 6; i++) m.box(a - .4, .32 + .064 * i, .66 + .11 * (i % 3), .064, .064,
      .93 - .11 * (i % 3), i % 2 ? 0x897e5a : 0xa49672)
    m.box(a - .61, .07, .035, .29, 1.34, .19, timber)
  }
}

// Knock the bright paint back towards the grey-brown of the boards.
// Keep the existing finish codes, including those used by the cutaway.
export function ageFittings(m: Mesh, start: number) {
  for (let i = start + 3; i < m.data.length; i += 5) {
    const paint = m.data[i]
    // The shell returns these two finishes through the doorway.
    if (paint === buildings.cabin.trim || paint === 0x936543) continue
    const channel = (shift: number, dust: number) => (Math.round(((paint >> shift) & 255) * .62) + dust) << shift
    m.data[i] = channel(16, 27) | channel(8, 26) | channel(0, 20)
  }
}
