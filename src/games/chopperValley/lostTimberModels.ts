import type { Point } from './flight.ts'
import type { Cell, Mesh } from './geometry.ts'
import { locomotive } from './abandonedTrain.ts'
import { hillside, pools, poolRadius, rail, trestles, wreck } from './lostTimber.ts'
import { stone, tussock } from './scenery.ts'
import { randomStream, terrainHeight } from './valley.ts'

const timber = 0x674331, oak = 0x986b47, iron = 0x303338, rust = 0x914534
const wood = [0x996f51, 0xa17755, 0x91664a, 0x87654b, 0xac8862]
const rock = [0x807872, 0xa49985, 0x746e69, 0x625e56]
const sides = [-1, 1]

// Fade a whole prop together when it passes between the camera and the pilot.
function model(cell: Cell, x: number, y: number, z: number, draw: (m: Mesh) => void) {
  const m = cell(x, y), start = m.data.length, parts = m.parts.length
  const transform = m.transform, material = m.material
  m.material = 0
  m.transform = ([a, b, c]) => [x + a, y + b, z + c]
  draw(m)
  m.parts.length = parts
  m.part(start)
  m.transform = transform
  m.material = material
}

function railway(cell: Cell) {
  const { start, end, half, y, z } = rail
  for (const x of trestles) {
    model(cell, x, y, z, m => {
      const floor = Math.min(...sides.map(s => terrainHeight(x, y + 3 * s))) - z - .6
      m.box(-.33, -2, -.81, .66, 4, .36, oak)
      for (const s of sides) {
        m.box(-.17, s * 1.15 - .17, floor, .34, .34, -.81 - floor, timber)
        m.tube([0, s * 1.58, -.77], [0, s * (1.58 - floor * .13), floor], .19, timber, 6)
        for (let top = -.91; top > floor; top -= 5) {
          const b = 1.58 - top * .13
          m.tube([s * .2, b, top], [s * .2, -b - .65, top - 5], .128, oak, 5)
          m.tube([s * .2, -b, top], [s * .2, b + .65, top - 5], .128, oak, 5)
        }
        if (x < trestles.at(-1)!) {
          const low = Math.max(floor, terrainHeight(x + 8, y) - z) - .3
          for (let top = -.9; top > low; top -= 6) {
            m.tube([0, s * 1.15, top], [8, s * 1.15, top - 6], .15, timber, 6)
            m.tube([8, s * 1.15, top], [0, s * 1.15, top - 6], .15, oak, 6)
          }
        }
      }
    })
  }
  for (let x = start; x < end; x += 8) {
    model(cell, x, y, z, m => {
      for (const s of sides) {
        m.box(0, s * 1.07 - .16, -.55, 8, .32, .42, timber)
        m.box(0, s * .54 - .06, 0, 8, .12, .095, 0x6d4436)
        m.sheet(0, s * .54 - .047, .1, 8, .094, 0xb0a18c)
      }
      for (let i = 0; i < 20; i++) {
        const board = wood[(x + i * 3 + Math.floor(i / 3)) % wood.length]
        m.box(.4 * i, -half, -.16, .381, half * 2, .16, board)
      }
    })
  }
  model(cell, end - 1, y, z, m => {
    for (const s of sides) m.tube([.9, s * .7, 0], [-.2, s * .7, .8], .14, timber)
    m.box(-.32, -1.2, .58, .3, 2.4, .32, rust)
    m.box(-.34, -.29, .59, .03, .58, .3, 0xffdc98)
  })
  // Split timber portal with a rockfall spilling over the last sleepers.
  model(cell, start, y, z, m => {
    m.box(-4, -2.9, -.4, 4.23, 5.8, 6.1, 0x625a52)
    m.box(.23, -2.2, 0, .08, 4.4, 4.83, 0x231e21)
    for (const s of sides) {
      m.box(.3, s * 2.32 - .26, -.3, .54, .52, 5.18, timber)
      m.tube([.58, s * 2.13, 3.5], [.58, s * .8, 4.87], .24, oak, 5)
    }
    m.box(.22, -3, 4.87, .68, 6, .58, oak)
    const rand = randomStream(189)
    for (let i = 0; i < 44; i++) {
      const a = rand() ** 2, b = rand() * 4 - 2
      const base = (1 - a) ** 3 * (2.5 - .4 * b) * rand()
      stone(m, .72 + a * 2.3, b, base - .33, .65 + rand() * .7, .72 + rand() * .65, rock[i % 4], rand)
    }
    m.tube([.92, -1.8, 2.62], [2.34, 1.7, .42], .19, timber)
  })
}

function platform(cell: Cell) {
  model(cell, 1378, 619, 72.05, m => {
    m.box(-7, -1.5, -.36, 14, 3, .31, timber)
    for (let i = 0; i < 40; i++) m.sheet(-7 + i * .35, -1.5, 0, .34, 3, wood[i % 5])
    m.box(-6.8, .43, 0, 1.01, .89, .79, oak)
    m.box(-6.7, .39, .03, .1, .97, .78, timber)
    m.box(-6.02, .39, .03, .1, .97, .78, timber)
    const rand = randomStream(425)
    for (let i = 0; i < 36; i++) tussock(m, rand() * 14 - 7, 1.36 - rand() * .49, .12 + rand() * .52, rand)
  })
  model(cell, 1364, rail.y, rail.z, locomotive)
}

function springs(cell: Cell) {
  const rand = randomStream(388)
  for (const pool of pools) {
    const { x, y, aspect } = pool
    for (let i = 0; i < 32; i++) {
      const a = i * Math.PI / 16
      const radius = poolRadius(pool, a) + .66
      const u = x + Math.cos(a) * radius, v = y + aspect * Math.sin(a) * radius
      // Leave low shingle at the entries facing the boardwalk.
      if (Math.abs(u - 1260) < 1.4 || (Math.abs(v - y) < 1.5 && (x - u) * (x - 1260) > 0)) continue
      const z = terrainHeight(u, v)
      model(cell, u, v, z, m => {
        if (rand() < .73) stone(m, 0, 0, -.25, .39 + rand() * .65, .32 + rand() * .62, rock[i % 4], rand)
        tussock(m, Math.cos(a) * .38, Math.sin(a) * .38, .21 + rand() * .51, rand)
      })
    }
  }
  model(cell, 1260, 681, 24.16, m => {
    for (let i = 0; i < 55; i++) m.box(-1, -11 + i * .4, -.25, 2, .384, .25, wood[(i * 3) % 5])
    for (let i = 0; i < 28; i++) m.box(-12 + i * .393, 6, -.25, .377, 2, .25, wood[i % 5])
    for (const s of sides) {
      for (let j = -10; j < 11; j += 4) {
        if (s < 0 && j === 6) continue
        m.cone(s * .98, j, -.24, .13, .11, .58, timber)
      }
    }
  })
}

function airframe(m: Mesh) {
  const alloy = 0xadaea4, paint = 0xb24e35, glass = 0x34484c
  const p = (x: number, y: number, z: number): Point => [x, y, z - y * .31]
  // Two torn sections, with the tree rooted in the gap behind the last window.
  m.tube(p(0, -5, .38), p(0, 1.4, .91), .98, alloy, 12)
  m.tube(p(0, -5.38, .48), p(0, -4.91, .42), .73, iron, 10)
  m.tube(p(0, -4.43, 1.03), p(0, -3.25, 1.21), .65, glass)
  m.tube(p(.16, 2.79, .81), p(.46, 6.96, 1.11), .56, alloy)
  m.box(.32, 5.64, -1.19, .22, 1.31, 2.57, alloy)
  m.box(.31, 5.64, .88, .24, 1.31, .35, paint)
  m.box(-2.03, 5.51, -.85, 4.97, 1.34, .15, alloy)
  for (const s of sides) {
    m.tube(p(s * .97, -4.64, .39), p(s * .97, 1.38, .91), .071, paint, 5)
    for (let i = 0; i < 5; i++) {
      const y = i * .82 - 2.74, z = 1.02 + .059 * y
      m.tube(p(s * .8, y, z), p(s * .992, y, z), .206, glass)
    }
    const engine = s * 2.63
    m.tube(p(engine, -2.74, .76), p(engine, -.48, .68), .65, iron, 10)
    m.tube(p(engine, -2.64, .76), p(engine, -2.33, .76), .68, paint, 10)
    m.tube(p(engine - .97, -2.85, .29), p(engine + .97, -2.85, 1.23), .086, 0x635f55, 5)
    m.tube(p(engine, -3.06, .76), p(engine, -2.73, .76), .21, alloy)
  }
  function wing(x: number, y: number, end: number, tip: number, lift: number) {
    const a = p(x, y - 1.4, .85), b = p(x, y + 1.4, .85)
    const c = p(end, tip + .89, lift), d = p(end, tip - .89, lift)
    m.quad(a, b, c, d, alloy)
    for (const [u, v] of [[a, d], [d, c], [c, b], [b, a]])
      m.quad(u, v, [v[0], v[1], v[2] - .19], [u[0], u[1], u[2] - .19], 0x767e7c)
  }
  wing(.6, -1.2, 7.76, -.74, .44)
  wing(-.55, -1.2, -3.33, -1, .43)
  wing(-2, 1.67, -7.61, 3.12, .14)
  // Stencil the faded roundel in the plane of the sloping wing.
  for (const [size, z, color] of [[.57, .57, paint], [.31, .59, 0xeee1bd]]) {
    for (let i = 0; i < 12; i++) {
      m.vertex(p(6.14, -.86, z), color)
      for (const j of [i, i + 1]) {
        const dx = size * Math.cos(j * Math.PI / 6)
        m.vertex(p(6.14 + dx, -.86 + size * Math.sin(j * Math.PI / 6), z - dx * .057), color)
      }
    }
  }
  const place = m.transform
  const rand = randomStream(37)
  m.transform = ([a, b, c]) => place(p(a, b, c))
  for (let i = 0; i < 37; i++) {
    const x = rand() * 7 - 3.5, y = rand() * 8 - 4
    tussock(m, x, y, .36 + rand() * .59, rand)
  }
}

export function lostTimber(cell: Cell) {
  railway(cell)
  platform(cell)
  springs(cell)
  model(cell, wreck.x, wreck.y, hillside(wreck.y), airframe)
}
