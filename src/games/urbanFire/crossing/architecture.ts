import type { Mesh, Vertex } from './mesh'
import type { Structure } from './region'
import type { TownDesign } from './town'

// Roofs are the visible elevations in the orthographic camera. Use massing,
// roof pitch, materials and working equipment to tell neighbouring lots apart.
const cream = 0xe7d7ae, lead = 0x435452, tile = 0xab6043, slate = 0x59717a, copper = 0x528076
const shopColors = {
  bakery: 0xb94a30, grocer: 0x537638, pharmacy: 0x258475, hardware: 0x3c5876, florist: 0x9d4c63,
}
type Shop = keyof typeof shopColors

// Painted trade signs. Keep strokes wide enough to read at one pixel per unit.
function tradeSign({ rect, disk, quad, solid }: Mesh, shop: Shop, x: number, y: number, z: number) {
  const enamel = shopColors[shop]
  solid(x - 16, y - 13, 32, 26, z, cream, z - 8, lead)
  rect(x - 14, y - 11, 28, 22, enamel, z + .25)
  const ink = 0xffefc8
  z += .5
  switch (shop) {
    case 'pharmacy':
      rect(x - 3, y - 9, 6, 18, ink, z)
      rect(x - 9, y - 3, 18, 6, ink, z)
      break
    case 'hardware':
      rect(x - 5, y - 8, 13, 6, ink, z)
      rect(x + 8, y - 9, 3, 8, ink, z)
      rect(x - 1, y - 2, 5, 11, 0xf2ad49, z)
      quad([x - 5, y - 8, z], [x - 5, y - 2, z], [x - 11, y + 1, z], [x - 9, y - 5, z], ink)
      break
    case 'bakery':
      disk(x, y, 12, z, 0xf5bc61, .55)
      for (const a of [-6, 0, 6]) {
        quad([x + a, y - 4, z + .2], [x + a + 3, y - 4, z + .2], [x + a, y + 3, z + .2], [x + a - 3, y + 3, z + .2], ink)
      }
      break
    case 'grocer':
      for (const a of [-3, 3]) disk(x + a, y + 2, 6, z, ink, 1.12)
      rect(x - 1, y - 9, 2, 6, ink, z)
      disk(x + 5, y - 7, 4, z, 0xb3d86a, .5)
      break
    case 'florist':
      for (const a of [-5, 5]) {
        disk(x + a, y, 4.4, z, ink)
        disk(x, y + a, 4.4, z, ink)
      }
      disk(x, y, 4, z + .2, 0xe7a12b)
      break
  }
}

export function townBuilding(mesh: Mesh, b: Structure, design: TownDesign, index: number) {
  const { x, y, width: w, height: h } = b
  const { rect, disk, solid, quad, vertex } = mesh
  const cx = x + w / 2, cy = y + h / 2
  const wall = [0xc49a7d, 0xd1c199, 0x978874, 0xb4af94][index % 4]
  const clay = [tile, 0x99503d, 0xb77c55, 0x995444][index % 4]
  const stone = [slate, 0x576461, 0x555c65, 0x6c7d80][index % 4]
  rect(x - 2, y - 2, w + 4, h + 4, 0x393f34, .35)

  function block(z: number, color = lead) {
    solid(x, y, w, h, z, color, -3, wall)
  }

  function parapet(a: number, v: number, width: number, depth: number, z: number, color = 0x8d9184) {
    rect(a, v, width, depth, cream, z + .2)
    rect(a + 2, v + 2, width - 2, depth - 2, lead, z + .4)
    rect(a + 4, v + 4, width - 7, depth - 7, color, z + .6)
  }

  function glass(a: number, v: number, width: number, depth: number, z: number, panes = 3) {
    solid(a, v, width, depth, z, 0xc3cabc, z - 5, lead)
    const pitch = (width - 2) / panes
    for (let i = 0; i < panes; i++) {
      rect(a + 2 + i * pitch, v + 2, pitch - 2, depth - 4, i % 2 ? 0x4b6c76 : 0x597e89, z + .25)
    }
    rect(a + 2, v + 3, width - 4, 2, 0x95b5b1, z + .5)
  }

  function stack(a: number, v: number, z: number) {
    solid(a - 5, v - 5, 10, 10, z, 0xbb8665, z - 24, 0x844c3a)
    rect(a - 3, v - 3, 6, 6, 0x352f28, z + .5)
  }

  function planters(a: number, v: number, count: number) {
    for (let i = 0; i < count; i++) {
      const u = a + 11 * i
      solid(u, v, 10, 12, 69, 0x926046, 65)
      rect(u + 1, v + 1, 8, 10, i % 2 ? 0x567039 : 0x3e613c, 70)
      rect(u + 2, v + 2, 4, 4, i % 3 ? 0x829850 : 0xe6b55c, 71)
    }
  }

  // A pitched roof with either a gable or clipped hip at each end.
  function pitch(a: number, v: number, width: number, depth: number, z: number, rise: number, color: number, hip = 0, across = true) {
    const run = across ? width : depth, span = across ? depth : width
    const pt = (i: number, j: number, k: number): Vertex => across ? [a + i, v + j, z + k] : [a + j, v + i, z + k]
    const l = pt(hip, span / 2, rise), r = pt(run - hip, span / 2, rise)
    const nw = pt(0, 0, 0), ne = pt(run, 0, 0), sw = pt(0, span, 0), se = pt(run, span, 0)
    quad(nw, ne, r, l, color)
    quad(l, r, se, sw, color - 0x10100c)
    for (const p of [nw, l, sw]) vertex(p, color - 0x080605)
    for (const p of [ne, se, r]) vertex(p, color - 0x1b1814)
    const cap = rise + .5
    quad(pt(hip, span / 2 - 1.8, cap), pt(run - hip, span / 2 - 1.8, cap),
      pt(run - hip, span / 2 + 1.8, cap), pt(hip, span / 2 + 1.8, cap), color + 0x272419)
    for (let i = hip + 9; i < run - hip - 2; i += 10) {
      for (const edge of [0, span]) quad(pt(i, edge, .25), pt(i + 1, edge, .25),
        pt(i + 1, span / 2, rise + .25), pt(i, span / 2, rise + .25), color - 0x201a14)
    }
  }

  switch (design) {
    case 'cottage':
      block(24)
      pitch(x + 1, y + 1, w - 2, h - 2, 24, 21, clay, w * .21)
      stack(x + 14, cy - 5, 51)
      glass(cx - 9, y + h * .67, 18, 11, 39, 2)
      break
    case 'bungalow':
      block(21)
      pitch(x + 1, y + 1, w - 2, h - 2, 21, 12, stone, w * .33)
      pitch(x + w * .24, cy, w * .52, h / 2, 22, 12, stone, 0, false)
      glass(cx - 12, y + h * .2, 24, 12, 31, 2)
      if (index % 2) stack(x + w * .76, cy - 4, 39)
      break
    case 'ranch':
      block(22)
      pitch(x, y, w * .69, h, 22, 12, clay)
      pitch(x + w * .69, y, w * .31, h, 22, 8, stone, 9, false)
      stack(x + w * .55, cy - 6, 40)
      break
    case 'duplex':
      block(38, cream)
      for (const a of [x, cx + 1]) {
        pitch(a, y, w / 2 - 1, h, 38, 14, stone, 7, false)
        stack(a + w * .25, y + 14, 59)
      }
      break
    case 'terrace':
      block(39, cream)
      for (let i = 0; i < 3; i++) {
        const a = x + w / 3 * i
        pitch(a + 1, y, w / 3 - 2, h, 39, 15, [clay, tile, stone][i])
        stack(a + w / 3 - 7, cy, 60)
      }
      break
    case 'villa':
      block(39)
      pitch(x, y, w, h, 39, 16, clay, w * .28)
      solid(cx - 15, cy - 15, 30, 30, 60, cream, 42)
      pitch(cx - 14, cy - 14, 28, 28, 60, 13, copper, 12)
      break
    case 'chalet':
      block(28)
      pitch(x + 1, y, w - 2, h, 28, 29, 0x805040, 0, false)
      stack(x + w * .34, y + h * .28, 62)
      for (const v of [y + h * .23, y + h * .62]) glass(x + w * .73, v, 12, 15, 44, 1)
      break
    case 'farmhouse':
      block(30)
      pitch(x, y, w, h * .68, 30, 19, 0x954735)
      pitch(x, y + h * .68, w, h * .32, 30, 7, 0x84948b)
      stack(x + 13, y + h * .34, 56)
      stack(x + w - 13, y + h * .34, 56)
      break
    case 'craftsman':
      block(31)
      pitch(x, y, w, h, 31, 18, stone)
      pitch(x + w * .16, cy, w * .68, h / 2, 31, 17, copper, 0, false)
      pitch(cx - 15, cy + 6, 30, h / 2 - 6, 32, 18, stone, 0, false)
      stack(x + 9, cy - 10, 54)
      break
    case 'modern':
      block(27)
      parapet(x, y, w, h, 27)
      solid(x + 2, y + 2, w * .62, h - 16, 44, cream, 27)
      glass(x + 7, y + 7, w * .62 - 10, h * .32, 46)
      glass(x + 7, y + 10 + h * .32, w * .62 - 10, h * .32, 46)
      break
    case 'walkup':
      block(57)
      parapet(x, y, w, h, 57)
      solid(x + 6, y + 6, 21, 25, 66, 0xabb4a5, 57)
      stack(x + w - 15, y + 14, 69)
      // Laundry lines between brick parapets.
      for (const v of [cy + 2, cy + 17]) {
        rect(x + 4, v, w - 8, 1.5, lead, 60)
        for (let i = 0; i < 5; i++) {
          rect(x + 8 + i * 10, v + 1, 8, 6 + (i % 3) * 2, [cream, slate, 0xd3975b, 0xa25948][(i + index) % 4], 60.5)
        }
      }
      break
    case 'gallery':
      block(54)
      pitch(x, y, w, h - 15, 54, 11, clay, 10)
      for (let i = 0; i < 4; i++) {
        const a = x + (w / 4) * i
        rect(a + 1, y + h - 14, w / 4 - 2, 13, cream, 55)
        rect(a + 2, y + h - 12, w / 4 - 4, 8, i % 2 ? copper : 0xb65f43, 55.5)
      }
      break
    case 'courtyard':
      // A private light well enclosed on four sides, within solid cover.
      block(12, 0xb5ab8f)
      disk(cx, cy, 9, 14, 0x4e703c)
      disk(cx - 2, cy - 2, 6, 18, 0x698749)
      for (const a of [x, x + w * .7]) {
        solid(a, y, w * .3, h, 66, cream, 12)
        pitch(a + 1, y, w * .3 - 2, h, 66, 9, stone, 11, false)
      }
      for (const v of [y, y + h * .67]) {
        solid(x + w * .3, v, w * .4, h * .33, 59, 0x959582, 12)
        glass(cx - 11, v + 4, 22, 12, 63)
      }
      break
    case 'maisonette':
      block(47)
      for (let i = 0; i < 3; i++) {
        const a = x + w / 3 * i
        pitch(a + 1, y, w / 3 - 1, h, 47, 12, i === 1 ? stone : clay, 12, false)
        glass(a + w / 6 - 6, cy - 9, 12, 18, 60, 1)
      }
      break
    case 'garden':
      block(64)
      parapet(x, y, w, h, 64, 0xbaa98a)
      glass(x + 7, y + 7, w - 14, 18, 69, 6)
      for (const v of [cy, y + h - 18]) planters(x + 8, v, Math.floor((w - 14) / 11))
      break
    case 'bakery':
    case 'pharmacy':
    case 'grocer':
    case 'hardware':
    case 'florist': {
      block(32)
      const color = shopColors[design]
      parapet(x, y, w, h, 32, design === 'bakery' ? 0xc39572 : 0x919586)
      if (design === 'bakery') {
        pitch(x + 3, y + 3, w - 6, h * .44, 33, 9, clay)
        stack(x + w - 14, y + 14, 51)
      } else if (design === 'hardware') {
        for (let i = 0; i < 3; i++) pitch(x + w / 3 * i + 2, y + 3, w / 3 - 3, h * .45, 33, 8, stone, 0, false)
      } else if (design === 'florist') {
        glass(x + 5, y + 5, w - 10, h * .45, 37, 6)
      } else {
        glass(x + 6, y + 7, w - 33, 14, 36)
        solid(x + w - 21, y + 7, 15, 18, 38, 0xbcc1ab, 32)
        for (let i = 0; i < 3; i++) rect(x + w - 19, y + 10 + i * 4, 11, 2, lead, 38.5)
      }
      const n = 2 * Math.floor(w / 13) + 1
      for (let i = 0; i < n; i++) {
        const a = x + i * w / n
        quad([a, y + h - 9, 37], [a + w / n, y + h - 9, 37], [a + w / n, y + h + 3, 29],
          [a, y + h + 3, 29], i % 2 ? cream : color)
      }
      tradeSign(mesh, design, cx, y + h - 22, 40)
      break
    }
    case 'pub':
      block(40)
      pitch(x, y, w, h, 40, 16, 0x3d5d53, 14)
      for (const a of [x + 10, x + w - 10]) stack(a, cy, 65)
      // Gilt-edged sign with a foaming pint.
      solid(cx - 16, cy - 15, 32, 30, 57, 0xd3a354, 44)
      rect(cx - 14, cy - 13, 28, 26, 0x243e35, 57.3)
      rect(cx + 4, cy - 5, 7, 11, cream, 57.6)
      rect(cx + 4, cy - 3, 5, 7, 0x243e35, 58)
      rect(cx - 8, cy - 6, 14, 15, 0xe59c33, 58.3)
      rect(cx - 6, cy - 5, 3, 12, 0xf5ce70, 58.6)
      rect(cx - 9, cy - 9, 16, 5, cream, 59)
      break
    case 'gas':
      solid(x, y, w, h - 8, 22, lead, -3, wall)
      parapet(x, y, w, h - 8, 22)
      glass(x + 7, y + 6, w - 14, 13, 26, 7)
      // Twin pump islands at the front of the shop. All pillars stay on
      // the collision footprint, leaving a full-width forecourt to drive on.
      solid(x, cy - 6, w, h / 2 - 2, 33, 0xc84e32, 30)
      rect(x, cy - 4, w, h / 2 - 7, cream, 33.4)
      rect(x, y + h - 16, w, 5, 0xe2a437, 33.8)
      for (const a of [x + w * .25, x + w * .75]) {
        solid(a - 9, y + h - 8, 18, 8, 3, 0xddd3bd)
        solid(a - 6, y + h - 7, 12, 6, 20, 0xb83f2e, 3)
        rect(a - 3, y + h - 6, 6, 3, 0x374348, 20.5)
      }
      // Fuel pump emblem and hose.
      rect(cx - 11, cy - 2, 14, 18, 0xb5432b, 34)
      rect(cx - 8, cy + 1, 8, 6, cream, 34.5)
      rect(cx + 3, cy + 11, 7, 3, lead, 34)
      rect(cx + 8, cy + 2, 3, 12, lead, 34)
      rect(cx + 6, cy, 5, 5, lead, 34)
      break
    case 'school':
      block(45)
      for (const a of [x, cx]) {
        pitch(a, y, w / 2, h, 45, 12, 0xa6583f, 12, false)
        for (const v of [y + 7, y + h - 19]) glass(a + w / 4 - 10, v, 20, 12, 58)
      }
      // Bell tower with a clock face.
      solid(cx - 17, cy - 17, 34, 34, 68, copper, 45)
      disk(cx, cy, 15, 69, lead)
      disk(cx, cy, 12, 69.5, cream)
      rect(cx - 1.5, cy - 10, 3, 11, lead, 70)
      rect(cx - 1.5, cy - 1.5, 9, 3, lead, 70)
      break
    case 'schoolHall':
      // The schoolyard is shared with the staff car park, so play on the
      // flat roof of the gym. Draw the whole court within the parapet.
      block(34)
      parapet(x, y, w, h, 34, 0x9b654d)
      rect(x + 6, cy - 19, w - 12, 38, cream, 35)
      rect(x + 8, cy - 17, w - 16, 34, 0x507b70, 35.3)
      rect(cx - 1, cy - 17, 2, 34, cream, 35.6)
      disk(cx, cy, 8, 36, cream)
      disk(cx, cy, 6, 36.3, 0x9b654d)
      for (const side of [-1, 1]) {
        const a = side < 0 ? x + 7 : x + w - 20
        rect(a, cy - 8, 13, 16, cream, 36)
        rect(a + 2, cy - 6, 9, 12, 0xa8674b, 36.4)
        solid(side < 0 ? a : a + 11, cy - 5, 2, 10, 44, cream, 34)
      }
      break
    case 'clinic':
    case 'hospital': {
      const clinic = design === 'clinic'
      // Only Civic's east/west wing shares its cross with a second roof.
      // Hospitals placed through Studio can be wide and freestanding.
      const wing = !clinic && b.setback === undefined && w > h
      const z = clinic ? 36 : wing ? 55 : 65
      block(z)
      parapet(x, y, w, h, z, 0xb7beae)
      if (wing) {
        glass(x + 8, y + 8, 60, h - 16, z + 4, 5)
        glass(x + w - 62, y + 8, 55, h - 16, z + 4, 5)
        rect(x + w - 6, y + 8, 5, h - 16, 0xb94838, z + 1)
      } else {
        if (h >= 136) {
          for (const v of [y + 7, y + h - 32]) glass(x + 8, v, w - 16, 25, z + 5, clinic ? 11 : 5)
        }
        if (w >= 170 && h >= 110) {
          for (const a of [x + 6, x + w - 43]) pitch(a, y + 35, 37, h - 70, z + 1, 11, copper, 12, false)
        } else if (h >= 176 && w >= 80) {
          for (const v of [y + 37, y + h - 51]) {
            for (let i = 0; i < 4; i++) solid(cx - 32 + i * 17, v, 14, 14, z + 4, 0x85958a, z)
          }
        }
        const r = Math.min(34, w / 2 - 5, h / 2 - 5)
        disk(cx, cy, r, z + 1, 0x698679)
        disk(cx, cy, r - 3, z + 1.4, 0xf2edcf)
        const arm = r * .7, half = arm / 3
        rect(cx - half, cy - arm, 2 * half, 2 * arm, 0xb74938, z + 2)
        rect(cx - arm, cy - half, 2 * arm, 2 * half, 0xb74938, z + 2)
      }
      break
    }
    default: design satisfies never
  }
}
