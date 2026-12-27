import { at } from './buildings/axes.ts'
import { cabinClearing, cabinMast, dipBars, mailbox, pullUpBar, turnoff } from './district.ts'
import { cabinTank } from './hose.ts'
import { bowser } from './yards.ts'
import type { Point } from './flight.ts'
import type { Cell, Mesh } from './geometry.ts'
import { dogBed, photoTin, type Cabin } from './home.ts'
import { suv } from './motorPool.ts'
import { plinth, roofing } from './finishes.ts'

// The flag and the faded white band face the road in both directions.
export function turnoffYard(cell: Cell) {
  const { x, y } = mailbox
  const post = cell(x, y)
  // This cell can still have the terrain material from the grass verge.
  const material = post.material
  post.material = 8
  post.tube([x - .12, y, 0], [x, y, 1.04], .086, 0x835638, 5)
  post.box(x - .33, y - .095, .968, .66, .19, .1, 0x694533)
  post.box(x - .284, y - .158, 1.07, .58, .316, .264, 0xe3101c)
  post.tube([x - .286, y, 1.312], [x + .297, y, 1.312], .161, 0xff1b25, 10)
  for (const side of [-1, 1]) {
    post.box(x + .08, y + side * .17 - .012, 1.16, .052, .024, .51, 0xffefc5)
    post.box(x + .132, y + side * .17 - .012, 1.54, .155, .024, .13, 0xff1020)
    post.box(x - .21, y + side * .16 - .008, 1.146, .215, .016, .096, 0xe9cf94)
  }
  post.material = material
  porchBoards(cell(turnoff.x, turnoff.y))
}

export function outdoorGym(bar: Mesh) {
  at(bar, pullUpBar.x, pullUpBar.y, pullUpBar.z, 0, () => {
    const { height, half } = pullUpBar
    // Two bays of rubber tiles on a timber platform with a brass edge.
    bar.box(-1.47, -1.46, -.025, 4.99, 2.89, .038, 0x936039)
    for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++)
      bar.sheet(-1.394 + i * .694, -1.39 + j * .689, .026, .684, .68, (i + j) % 2 ? 0x334c4a : 0x395251)
    for (const x of [-1.34, 1.59, 3.28]) bar.sheet(x, -1.36, .036, .042, 2.69, 0xe0b974)
    for (const side of [-1, 1]) {
      const x = side * half
      bar.box(x - .085, -.085, 0, .17, .17, height + .14, 0x9a6037)
      bar.box(x - .107, -.107, 0, .214, .214, .31, 0x545c60)
      bar.box(x - .094, -.094, height + .105, .188, .188, .042, 0x3c514b)
      bar.box(x - .09, -.09, height - .074, .18, .18, .148, 0x647479)
      bar.tube([side * .245, 0, height], [side * .474, 0, height], .037, 0xe09036, 8)
      const u = dipBars.x - pullUpBar.x + side * dipBars.half
      for (const v of [-.74, .74]) {
        bar.cone(u, v, .026, .122, .102, .053, 0x697577, 8)
        bar.cone(u, v, .079, .045, .045, dipBars.height - .08, 0xd57a26, 8)
      }
      bar.tube([u, -.94, dipBars.height], [u, .94, dipBars.height], .039, 0xb9c7c4, 8)
      bar.tube([u, -.39, dipBars.height], [u, .39, dipBars.height], .048, 0x243338, 8)
      for (const end of [-.41, .41])
        bar.tube([u, end - .018, dipBars.height], [u, end + .018, dipBars.height], .049, 0xffb447, 8)
    }
    bar.tube([-half - .124, 0, height], [half + .124, 0, height], .026, 0x344142, 8)
  })
}

export function homeFuel(m: Mesh) {
  at(m, cabinTank.x, cabinTank.y, cabinClearing.z, 0, () => bowser(m, 0, 0))
  m.material = 8
  const { x, y, h } = cabinMast
  const rise = (h - cabinClearing.z) / 8
  for (let i = 0; i < 8; i++) m.cone(x, y, cabinClearing.z + i * rise, .082, .082, rise, i % 2 ? 0xfff0d4 : 0xc44926)
  m.cone(x, y, cabinClearing.z, .34, .25, .39, 0x405055)
}

function porchBoards(m: Mesh) {
  const material = m.material
  m.material = plinth
  at(m, turnoff.x, turnoff.y, turnoff.z, turnoff.turn, () => {
    for (let i = 0; i < 13; i++) {
      const v = 3.76 + i * .16
      m.box(-4.86, v, .002, 9.72 - .018 * (i % 4), .154, .033, [0x977658, 0x826447, 0xa0825e][i % 3])
      // Lighter boards under the missing swing.
      m.sheet(2.46, v, .038, 1.52, .154, i % 2 ? 0xb19971 : 0xbba076)
    }
    for (const u of [2.54, 3.9]) m.cone(u, 4.79, .04, .052, .052, .025, 0x493421, 6)
  })
  m.material = material
}

// Set the patches above the outer face of the pitched metal roof. They
// disappear with the facade when the room opens.
export function turnoffRoof(m: Mesh, cabin?: Cabin) {
  const material = m.material
  m.material = roofing
  const fixed = cabin?.roof === 'fixed'
  at(m, turnoff.x, turnoff.y, turnoff.z, turnoff.turn, () => {
    if (cabin?.swing) {
      // Ruth's photograph puts the hangers above the old marks in the boards.
      m.material = 8
      for (const u of [2.54, 3.9]) {
        m.box(u - .05, 4.46, .37, .1, .69, .087, 0x784326)
        m.box(u - .04, 4.47, .46, .08, .075, .54, 0x874528)
        m.box(u - .04, 5.01, .46, .08, .075, .25, 0x874528)
        m.box(u - .059, 4.44, .7, .118, .68, .065, 0xe29a53)
        m.tube([u, 4.79, 2.64], [u, 4.79, 1.19], .022, 0x3b4543, 6)
        for (const y of [4.51, 5.05]) m.tube([u, 4.79, 1.19], [u, y, .425], .018, 0x474d48, 6)
      }
      for (let i = 0; i < 4; i++) {
        const wood = i % 2 ? 0xb96733 : 0xc77b43
        m.box(2.43, 4.47 + i * .166, .451, 1.58, .151, .056, wood)
        m.box(2.43, 4.42, .524 + i * .127, 1.58, .059, .114, wood)
      }
      m.box(2.409, 4.409, 1.023, 1.622, .102, .069, 0xe29a53)
      m.material = roofing
    }
    if (fixed) {
      m.quad([-4.88, 3.75, 2.78], [4.88, 3.75, 2.78], [4.88, 5.93, 2.46], [-4.88, 5.93, 2.46], 0x477765)
      m.box(-4.88, 5.92, 2.26, 9.76, .04, .21, 0x325846)
      for (let i = -10; i <= 10; i++) {
        const x = i * .46
        m.tube([x, 3.75, 2.785], [x, 5.93, 2.465], .025, 0x789e85, 4)
      }
    }
    // The cottage has a short ridge along the street, with four hips.
    const slope = 2.45 / 3.75
    for (const side of [-1, 1]) {
      if (fixed) {
        const top = 5.55, low = top - 4.22 * slope
        m.quad([-1.25, 0, top], [1.25, 0, top], [5.47, side * 4.22, low], [-5.47, side * 4.22, low], 0x466e61)
        m.vertex([side * 1.25, 0, top], 0x395c54)
        for (const end of [-1, 1]) m.vertex([side * 5.47, end * 4.22, low], 0x395c54)
        for (let i = -10; i <= 10; i++) {
          const x = i * .49, v = Math.max(0, Math.abs(x) - 1.25)
          m.tube([x, side * v, top - v * slope], [x, side * 4.22, low], .019, 0x709180, 4)
        }
      } else {
        const patch = (x: number, y: number, w: number, d: number, paint: number, z = 5.555) => {
          const high = z - slope * y, low = high - d * slope
          m.quad([x, side * y, high], [x + w, side * y, high],
            [x + w, side * (y + d), low], [x, side * (y + d), low], paint)
        }
        patch(-2.4, 2.5, 1.91, 1.18, 0x964f34)
        patch(-3.49, 3.61, 1.26, .57, 0x80523c)
        patch(-.26, 1.19, 2.49, 2.8, 0x355b76)
        for (const x of [-.14, 1.99]) patch(x, 1.14, .106, 2.9, 0xa2794f, 5.59)
      }
    }
    m.material = 8
    if (!fixed) {
      // Scraps screwed across the broken pane until the first repair.
      at(m, 1, -.25, 0, 0, () => {
        for (const [z, rise, color] of [[1.02, .12, 0x956741], [1.39, -.08, 0xb78959], [1.56, .23, 0x875538]]) {
          m.quad([.74, 4.23, z], [2.31, 4.23, z + rise], [2.31, 4.23, z + rise + .18], [.74, 4.23, z + .18], color)
          for (const u of [.8, 2.2]) m.box(u, 4.232, z + (u - .74) * rise / 1.57 + .064, .044, .015, .044, 0x493724)
        }
      })
    } else if (cabin?.stage === 'home') {
      for (const x of [-2.5, 2.5]) {
        m.box(x - .65, 3.85, .63, 1.3, .26, .22, 0x924b31)
        m.box(x - .68, 3.825, .82, 1.36, .307, .057, 0xd28a57)
        for (let i = 0; i < 7; i++) {
          const u = x - .52 + .174 * i, z = .905 + .037 * (i % 3)
          m.cone(u, 3.97, .85, .061, .132, z - .8, i % 2 ? 0x617f39 : 0x466538, 5)
          m.cone(u, 4.02, z + .04, .055, .067, .081, i % 2 ? 0xffc945 : 0xf15937, 5)
        }
      }
    }
  })
  m.material = material
}

export function roofLoad(m: Mesh) {
  const z = suv.roof + .015
  m.box(-2, -.5, z, 2.56, 1, .068, 0x466e61)
  for (const y of [-.46, -.23, 0, .23, .46]) m.box(-2, y - .018, z + .068, 2.56, .036, .018, 0x749685)
  for (const x of [-1.68, .19]) m.box(x, -.54, z - .028, .06, 1.08, .123, 0xffab28)
}

// A red biscuit tin with a cream lid and two prints tucked under the string.
export function photographs(m: Mesh, x = photoTin.x, y = photoTin.y, z = .77) {
  at(m, x, y, z, -.16, () => {
    m.box(-.213, -.148, 0, .426, .296, .137, 0xab3423)
    m.box(-.224, -.159, .137, .448, .318, .035, 0xe04c31)
    m.box(-.185, -.119, .172, .37, .238, .008, 0xffdda0)
    for (const x of [-.145, .006]) {
      m.box(x, -.091, .18, .133, .174, .009, 0xfff6d7)
      m.box(x + .012, -.08, .189, .109, .121, .005, 0x715040)
    }
    m.box(-.014, -.161, .18, .021, .322, .015, 0x916f45)
  })
}

// Kit keeps a pillow and a folded wool blanket on the spare cushion.
export function couchBedding(m: Mesh, sofa: { x: number; y: number }) {
  at(m, sofa.x + .5, sofa.y - .2, .466, 0, () => {
    m.box(-.32, -.21, 0, .63, .43, .09, 0x994733)
    m.box(-.31, -.22, .09, .61, .44, .074, 0xc8643b)
    for (const x of [-.24, .16]) m.box(x, -.222, .09, .055, .445, .077, 0xefd29b)
    m.box(-.26, -.18, .164, .52, .37, .102, 0xeee4c9)
    m.box(-.23, -.15, .266, .46, .31, .03, 0xfff9e5)
  })
}

// A quilted pad with a rolled edge. Lower the lip towards the bedroom
// so Pepper can rest her chin on it and step out towards Jason.
export function pepperBed(m: Mesh) {
  const { x, y, radius, aspect, cushion } = dogBed
  const count = 20
  const point = (i: number, r: number, height: number): Point => {
    const a = i * 2 * Math.PI / count
    const lip = 1 - .74 * Math.max(0, Math.cos(a)) ** 4
    return [x + r * Math.cos(a), y + r * aspect * Math.sin(a), height > cushion ? cushion + (height - cushion) * lip : height]
  }
  m.cone(x, y, .007, radius - .04, radius - .09, cushion - .007, 0xe3a353, count, aspect)
  const rings = [
    [radius - .045, .003, 0x245354], [radius, .123, 0x397673],
    [radius - .027, .181, 0xffe6ae], [radius - .052, .185, 0x478784],
    [radius - .096, .14, 0x315f5a], [radius - .112, cushion, 0],
  ]
  for (let j = 1; j < rings.length; j++) {
    const [a, low, color] = rings[j - 1], [b, high] = rings[j]
    for (let i = 0; i < count; i++)
      m.quad(point(i, a, low), point(i + 1, a, low), point(i + 1, b, high), point(i, b, high), color)
  }
  // A cream bone sewn into the centre of the cushion.
  m.sheet(x - .138, y - .044, cushion + .003, .276, .088, 0xffedc5)
  for (const u of [-.134, .134]) for (const v of [-.044, .044])
    m.cone(x + u, y + v, cushion, .057, .055, .005, 0xffedc5, 8)
}

export function stoveFire(m: Mesh, time: number) {
  // The door faces the centre of the room.
  at(m, 1.21, .84, 0, Math.PI / 2, () => {
    // Enamel kettle on the front ring, clear of the flue.
    m.cone(0, .126, .81, .174, .174, .023, 0xe14f21, 12)
    m.cone(0, .126, .833, .147, .099, .16, 0xba3521, 10)
    m.cone(0, .126, .993, .104, .05, .036, 0xfbc178, 10)
    m.tube([-.111, .13, .9], [-.196, .13, 1], .036, 0xd14324)
    for (const x of [-.116, .116]) m.tube([x, .13, .95], [x, .13, 1.085], .016, 0x332822)
    m.tube([-.116, .13, 1.085], [.116, .13, 1.085], .025, 0x332822)
    m.box(-.196, .326, .256, .392, .012, .24, 0xb33d17)
    for (let i = 0; i < 5; i++) {
      const h = .112 + .048 * Math.sin(time * 5 + i * 9) + (i === 2 ? .048 : 0)
      m.box(-.172 + i * .07, .339, .265, .061, .009, h, i % 2 ? 0xffb432 : 0xff7621)
    }
    m.box(-.183, .349, .278, .366, .012, .029, 0x422e21)
  })
}
