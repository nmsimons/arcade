import { at } from './buildings/axes.ts'
import { canopyTrim, porchPlan } from './buildings/fixtures.ts'
import { buildings, canopyPosts } from './buildings/inventory.ts'
import { bunkhouse, campPosts, campRoof } from './camp.ts'
import { turnoff } from './district.ts'
import { lettering } from './lettering.ts'
import type { Mesh } from './geometry.ts'

const bark = 0x79462e, cedar = 0xa56536, pine = 0xd69957
const iron = 0x273c3e, spruce = 0x1c6255, trim = 0xf4cf94

// Three pairs of rafters carry a corrugated green roof over the existing
// picnic table. Keep the posts visible when the camera cuts the roof away.
export function shelterFrame(m: Mesh) {
  m.material = 8
  for (const p of campPosts) {
    m.box(p.x - .094, p.y - .094, 0, .188, .188, p.h, cedar)
    m.box(p.x - .132, p.y - .132, 0, .264, .264, .24, 0x7e7c72)
    for (const z of [.27, 2.31]) m.box(p.x - .103, p.y - .103, z, .206, .206, .08, iron)
    m.tube([p.x, p.y, p.h - .79], [p.x + Math.sign(campRoof.x - p.x) * .69, p.y, p.h - .16], .089, pine, 5)
  }
}

export function shelterTop(m: Mesh) {
  m.material = 8
  const { x, front, width, back, lip, depth } = campRoof
  const pitch = (back - lip) / depth
  const place = m.transform
  m.transform = ([u, v, z]) => place([x + u, front + v, back - pitch * v + z])
  for (const v of [.47, depth - .47]) m.box(-2.11, v - .1, -.302, 4.22, .2, .227, cedar)
  for (const u of [-1.79, 0, 1.79]) m.box(u - .09, 0, -.203, .18, depth, .154, pine)
  m.box(-width / 2, 0, -.084, width, depth, .084, spruce)
  for (let i = 0; i <= 10; i++) m.box(-2.22 + i * .44, 0, 0, .043, depth, .032, 0x408679)
  for (const v of [0, depth]) m.box(-width / 2, v - .016, -.132, width, .032, .158, trim)
  m.transform = place
}

function lantern(m: Mesh, night: boolean) {
  m.box(-.059, -.027, .23, .118, .054, .39, iron)
  m.box(-.032, -.027, .549, .064, .33, .057, iron)
  m.tube([0, .24, .422], [0, .24, .55], .031, iron, 6)
  m.cone(0, .24, .323, .204, .062, .132, 0xc14a24, 8)
  m.material = night ? 28 : 8
  m.cone(0, .24, .032, .115, .135, .291, night ? 0xffdc78 : 0xffedc4, 8)
  m.material = 8
  m.cone(0, .24, -.018, .103, .152, .065, iron, 8)
  for (const x of [-.119, .119]) m.box(x - .013, .227, .02, .026, .026, .319, iron)
}

export function porchLamp(m: Mesh, night: boolean) {
  m.material = 8
  const porch = porchPlan(turnoff.id)!
  const post = canopyPosts(porch.width).find(x => x > 0)!
  const front = buildings[turnoff.id].depth / 2 + porch.depth - canopyTrim.inset
  at(m, turnoff.x, turnoff.y, turnoff.z, turnoff.turn, () => {
    at(m, -post, front + .084, 1.55, 0, () => lantern(m, night))
  })
}

function windowFrame(m: Mesh, night: boolean) {
  m.box(-.535, 0, .874, 1.07, .097, 1.114, trim)
  m.material = night ? 28 : 8
  m.box(-.455, .097, .958, .91, .018, .952, night ? 0xffc464 : 0x567e90)
  m.box(-.455, .116, 1.49, .91, .012, .42, night ? 0xffda85 : 0x82b8be)
  m.material = 8
  m.box(-.033, .105, .953, .066, .05, .96, bark)
  m.box(-.462, .105, 1.442, .924, .051, .055, bark)
  m.box(-.61, 0, .839, 1.22, .195, .089, pine)
}

export function lodge(m: Mesh, night: boolean) {
  const { x, y, w, d, h } = bunkhouse
  const eave = h - 1.27
  m.material = 8
  at(m, x, y, 0, 0, () => {
    m.box(-w, -d, .002, w * 2, d * 2, .24, 0x766758)
    m.box(-w, -d, .24, w * 2, d * 2, eave - .24, bark)
    for (const side of [-1, 1]) {
      const end = side * w
      m.quad([0, -d, h], [end, -d, eave], [end, d, eave], [0, d, h], 0x973929)
      for (const v of [-d, d]) {
        m.quad([0, v, h], [end, v, eave], [0, v, eave], [0, v, h], cedar)
        m.tube([0, v, h], [end, v, eave], .091, trim, 5)
      }
      for (let j = -4; j <= 4; j++)
        m.tube([0, .56 * j, h], [end, .56 * j, eave], .036, 0xc35b32, 5)
      at(m, 0, side * d, 0, side > 0 ? 0 : Math.PI, () => {
        for (let j = 0; j < 10; j++) m.box(-w, 0, .27 + j * .25, w * 2, .041, .205, cedar)
        for (const u of [-1.45, 1.45]) at(m, u, .042, 0, 0, () => windowFrame(m, night))
      })
      at(m, end, 0, 0, -side * Math.PI / 2, () => {
        for (let j = 0; j < 10; j++) m.box(-d, 0, .27 + j * .25, d * 2, .041, .205, cedar)
        m.box(-d, .041, 2.64, 2 * d, .137, .169, trim)
        for (const u of [-1.51, 1.51]) at(m, u, .042, 0, 0, () => windowFrame(m, night))
        if (side < 0) return
        m.box(-.62, .05, .126, 1.24, .08, 2.148, trim)
        m.box(-.536, .12, .126, 1.072, .074, 2.067, spruce)
        for (const u of [-.347, -.132, .083, .298]) m.box(u, .19, .17, .032, .018, 1.958, 0x337468)
        m.box(-.462, .197, 1.078, .113, .051, .125, 0xe9a63e)
        m.box(-.726, .107, 2.217, 1.452, .091, .391, iron)
        at(m, 0, .202, 2.278, Math.PI, () => lettering(m, 'BUNKS', 0, 0, 0, .053, trim))
        at(m, .782, .06, 1.59, 0, () => lantern(m, night))
      })
    }
    m.tube([0, -d, h], [0, d, h], .087, 0xd6673d, 6)
  })
}
