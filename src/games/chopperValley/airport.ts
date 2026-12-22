import { gymLines, ladderFrame, lineFrames } from './access.ts'
import {
  airfield,
  apron,
  bravo,
  charlie,
  circuit,
  fieldLimit,
  firstAid,
  grove,
  hangars,
  hills,
  home,
  loadingBay,
  planes,
  pylons,
  rails,
  readyRoom,
  rooftop,
  runway,
  schoolLots,
  serviceTracks,
  taxiway,
  trackHalf,
  trainingPads,
} from './airfield.ts'
import { at } from './buildings/axes.ts'
import { exterior } from './buildings/facades.ts'
import { liveRooms } from './buildings/liveRooms.ts'
import type { Lot } from './buildings/inventory.ts'
import { entry } from './buildings/structure.ts'
import { rollerDoor } from './buildings/shutter.ts'
import type { Point } from './flight.ts'
import { form, panels } from './forms.ts'
import { lettering } from './lettering.ts'
import { landingPad, Mesh } from './geometry.ts'
import { practiceCar, practiceYard } from './gym.ts'
import { fuelTank } from './hose.ts'
import type { Region, Tile } from './region.ts'
import {
  cabLadder,
  control,
  deckHalf,
  deckLadder,
  rescueBay,
  rescueShutter,
  towerCab,
} from './schoolBuildings.ts'
import { signalMast } from './valley.ts'
import { vehicle } from './vehicles.ts'
import { bowser } from './yards.ts'

const yellow = 0xffc13d,
  cream = 0xfff3d1,
  teal = 0x22666b,
  iron = 0x324951,
  red = 0xe65425
const tileSize = 64
const parts = new Map<number, ((m: Tile) => void)[]>()
function add(x: number, y: number, paint: (m: Tile) => void) {
  const key = Math.floor(x / tileSize) * 2048 + Math.floor(y / tileSize)
  if (!parts.has(key)) parts.set(key, [])
  parts.get(key)!.push(paint)
}

// The fence sits one full bay beyond the soft limit. Even at the edge
// there is room to swing the tail around without striking a fence post.
const fence = fieldLimit + 8
for (let i = 0; i < 4; i++) {
  const a = (i * Math.PI) / 2
  for (let u = -fence; u < fence; u += 8) {
    const x = u * Math.cos(a) + fence * Math.sin(a)
    const y = u * Math.sin(a) - fence * Math.cos(a)
    add(x, y, (m) =>
      at(m, x, y, 0, a, () => {
        m.material = 8
        m.box(-0.087, -0.087, 0, 0.174, 0.174, 1.43, iron)
        for (const z of [0.52, 1.14]) m.box(0, -0.032, z, 8, 0.064, 0.085, 0x64726d)
        if (u % 32 === 0) {
          m.box(-0.13, -0.13, 1.43, 0.26, 0.26, 0.36, red)
          for (const side of [-1, 0, 1])
            m.box(side * 0.75 - 0.375, 0.09, 0.69, 0.75, 0.1, 0.53, side ? red : cream)
        }
      }),
    )
  }
}

for (const [index, path] of serviceTracks.entries()) {
  const edges = path.map(({ x, y }, i) => {
    const a = path[i - 1] ?? (index ? path[0] : path[path.length - 2])
    const b = path[i + 1] ?? (index ? path[i] : path[1])
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    return (d: number, z: number): Point => [
      x + (d * (b.y - a.y)) / length,
      y - (d * (b.x - a.x)) / length,
      z,
    ]
  })
  for (let i = 1; i < path.length; i++) {
    const a = edges[i - 1],
      b = edges[i]
    add(path[i].x, path[i].y, (m) => {
      m.material = 3
      const strip = (d: number, r: number, h: number, color: number) =>
        m.quad(a(d - r, h), a(d + r, h), b(d + r, h), b(d - r, h), color)
      const z = index ? 0.004 : 0.013
      strip(0, trackHalf, z, 0x9c8d6d)
      strip(0, trackHalf - 0.33, z + 0.002, 0xbba37e)
      for (const side of [-1, 1]) strip(side * 0.84, 0.19, z + 0.004, 0xcab18a)
    })
  }
}

// Reuse the airport lettering on the ground. Its top edge faces the
// approach, so both ends of the strip read correctly from the cockpit.
function stencil(m: Mesh, text: string, x: number, y: number, size: number, reverse = false) {
  const place = m.transform,
    s = reverse ? -1 : 1
  m.transform = ([a, , z]) => place([x - a * s, y - z * s, 0.026])
  lettering(m, text, 0, 0, -2.5 * size, size)
  m.transform = place
}

for (let y = -runway.end; y < runway.end; y += 12)
  add(runway.x, y + 6, (m) => {
    const x = runway.x,
      w = runway.halfWidth
    m.material = 9
    m.sheet(x - w, y, 0.006, w * 2, 12, 0x4b555a)
    m.material = 0
    for (const s of [-1, 1]) {
      m.sheet(x + s * (w - 0.54) - 0.1, y, 0.018, 0.2, 12, cream)
      m.box(x + s * (w + 0.42) - 0.16, y, 0, 0.32, 0.32, 0.16, cream)
      m.sheet(x + s * 1.85 - 0.26, y, 0.012, 0.52, 12, 0x454e54)
    }
    if (Math.abs(y + 6) < 130) m.sheet(x - 0.2, y + 2, 0.017, 0.4, 6, cream)
    if (Math.abs(y + 6) === 150) {
      for (let k = -4; k <= 4; k++) m.sheet(x + k * 2.05 - 0.55, y + 2, 0.017, 1.1, 8, cream)
      stencil(m, y > 0 ? '36' : '18', x, Math.sign(y) * 137, 1.26, y < 0)
    }
  })

add(0, 0, (m) => {
  m.material = 9
  const { left, top, right, bottom } = apron
  m.sheet(left, top, 0.002, right - left, bottom - top, 0x999787)
  m.sheet(-7, bravo.y + 7, 0.002, 14, top - bravo.y - 7, 0x7c817d)
  m.sheet(-7, taxiway.top, 0.002, taxiway.right + 7, 14, 0x7c817d)
  for (const l of hangars) m.sheet(l.x - 10, top - 2, 0.002, 20, 2, 0x999787)
  m.material = 0
  // The training route is still legible with the overlay switched off.
  m.sheet(-0.16, bravo.y + 7.8, 0.015, 0.32, 24.4, yellow)
  m.sheet(7.8, bravo.y - 0.16, 0.015, charlie.x - 15.6, 0.32, yellow)
  for (const s of [-1, 1]) {
    m.sheet(6.5 * s - 0.08, -33, 0.012, 0.16, 23, cream)
    m.sheet(7, bravo.y + 6.5 * s - 0.08, 0.012, 40, 0.16, cream)
  }
  for (let i = 0; i < 5; i++) {
    const y = -10 - i * 5
    for (const side of [-1, 1]) {
      const x = side * 4.8
      m.sheet(x - 0.78, y - 0.2, 0.014, 1.56, 0.4, yellow)
      m.sheet(10 + i * 3.5, bravo.y + x - 0.78, 0.014, 0.4, 1.56, yellow)
    }
  }
  for (let x = -76; x <= -27; x += 6) m.sheet(x, -19, 0.011, 3.6, 0.17, cream)
  for (const { x: bay } of planes) {
    m.sheet(bay - 0.1, -21.5, 0.014, 0.2, 15, yellow)
    m.sheet(bay - 3, -6.5, 0.014, 6, 0.2, yellow)
  }
  for (let x = -13.8; x < -8; x += 0.73) m.sheet(x, -0.45, 0.015, 0.36, 2.16, cream)
  for (const [pad, id] of [
    [home, 'A'],
    [bravo, 'B'],
    [charlie, 'C'],
  ] as const) {
    stencil(m, id, pad.x, pad.y + 6.05, 0.2)
    for (const s of [-1, 1])
      for (const t of [-1, 1]) {
        const x = pad.x + s * 6.4,
          y = pad.y + t * 6.4
        m.cone(x, y, 0, 0.24, 0.2, 0.09, iron)
        m.cone(x, y, 0.09, 0.18, 0.12, 0.14, 0x76eeeb)
      }
  }
  // Ground equipment stays at the gym entrance, including when a
  // replay puts the trainer on the high deck.
  m.sheet(firstAid.x - 0.62, firstAid.y - 0.63, 0.013, 2.1, 1.26, 0x23745c)
  m.sheet(firstAid.x + 0.6, firstAid.y - 0.11, 0.017, 0.7, 0.22, cream)
  m.sheet(firstAid.x + 0.84, firstAid.y - 0.35, 0.017, 0.22, 0.7, cream)
  bowser(m, fuelTank.x, fuelTank.y)
  const { x, y, h } = signalMast
  for (let i = 0; i < 8; i++) m.cone(x, y, (i * h) / 8, 0.082, 0.082, h / 8, i % 2 ? cream : red)
  m.cone(x, y, 0, 0.34, 0.25, 0.39, iron)
  for (const r of rails) {
    for (let i = -2; i <= 2; i++) m.box(r.x + i * 2.4 - 0.07, r.y - 0.07, 0, 0.14, 0.14, 1.1, iron)
    for (let i = 0; i < 12; i++) m.box(11 + i * 0.8, r.y - 0.08, 0.92, 0.8, 0.16, 0.18, i % 2 ? cream : red)
  }
  const car = new Mesh()
  vehicle(car, practiceCar.length, practiceCar.color)
  at(m, practiceCar.x, practiceCar.y, 0.007, 0, () => m.object(() => m.stamp(car)))
  practiceYard(() => m)
  lineFrames(() => m, gymLines)
})

for (const pad of trainingPads) if (pad !== rooftop) add(pad.x, pad.y, (m) => landingPad(m, pad))

// Hide just the enclosed volume on entry. Leave decks, stairs and
// access equipment in the landscape throughout the transition.
const facades = new Map<Lot, (m: Mesh) => void>()
function building(lot: Lot, draw: (m: Mesh) => void) {
  facades.set(lot, draw)
  add(lot.x, lot.y, (m: Tile) => {
    const start = m.data.length / 5
    draw(m)
    m.facades ??= new Map()
    m.facades.set(lot, [start, m.data.length / 5])
  })
}

for (const l of schoolLots)
  building(l, (m) => {
    at(m, l.x, l.y, 0, l.turn, () => {
      m.stamp(exterior(l.id, l.metal))
      m.material = 8
      const ready = l === readyRoom
      const y = ready ? 4.15 : 10.88,
        z = ready ? 3.02 : 5.61,
        w = ready ? 3.5 : 7
      m.box(-w / 2, y - 0.17, z, w, 0.22, ready ? 0.6 : 1.2, teal)
      at(m, 0, y + 0.06, z + 0.1, Math.PI, () =>
        lettering(
          m,
          ready ? 'READY ROOM' : l === hangars[0] ? 'HANGAR 1' : 'HANGAR 2',
          0,
          0,
          0,
          ready ? 0.077 : 0.19,
        ),
      )
    })
  })

// Two high-wing aircraft tied down outside the hangars. Keep the wing,
// tailplane and fuselage separate so the pilot can walk between them.
for (const { x, y, paint } of planes)
  add(x, y, (m) => {
    at(m, x, y, 0, Math.PI / 2, () => {
      m.material = 8
      form(
        m,
        [
          [-4.58, 0, 1.23, 0.11, 0.14],
          [-1, 0, 1.26, 0.54, 0.54],
          [0.86, 0, 1.21, 0.58, 0.46],
          [1.98, 0, 1.23, 0.46, 0.41],
          [2.22, 0, 1.23, 0.27, 0.27],
        ],
        (band, face) => (band > 1 || face === 0 || face === 5 ? paint : cream),
        10,
        true,
      )
      panels(
        m,
        [
          [-1.3, 1.2, 0.54, 1.43, 0.12],
          [-0.7, 0.67, 0.48, 2.06, 0.13],
        ],
        [0x234b63],
        iron,
      )
      panels(
        m,
        [
          [-4.6, -3.32, 0.09, 1.4, 0.04],
          [-4.58, -4.09, 0.06, 2.48, 0.03],
        ],
        [paint],
      )
      panels(
        m,
        [
          [-0.85, 0.81, 5.26, 2.05, 0.34],
          [-0.8, 0.78, 5.22, 2.23, 0.34],
        ],
        [cream],
      )
      panels(
        m,
        [
          [-4.63, -3.66, 1.82, 1.38, 0.25],
          [-4.6, -3.69, 1.78, 1.49, 0.25],
        ],
        [cream],
      )
      for (const s of [-1, 1]) {
        m.box(-0.81, 4.55 * s - 0.21, 2.23, 1.59, 0.42, 0.012, paint)
        m.box(-0.81, 4.08 * s - 0.07, 2.23, 1.59, 0.14, 0.012, paint)
        m.tube([0.51, 0.39 * s, 0.99], [0.23, 3.32 * s, 2.07], 0.053, iron)
        m.tube([-0.33, 0.36 * s, 1.16], [-0.43, 1.16 * s, 0.26], 0.087, iron)
        m.tube([-0.43, 1.04 * s, 0.27], [-0.43, 1.26 * s, 0.27], 0.27, 0x253237, 10)
        m.tube([2.29, 0, 1.23], [2.29, 0.72 * s, 1.23 + 0.59 * s], 0.083, iron)
        m.tube([2.29, 0.72 * s, 1.23 + 0.59 * s], [2.29, 0.86 * s, 1.23 + 0.71 * s], 0.083, yellow)
      }
      m.tube([2.22, 0, 1.23], [2.52, 0, 1.23], 0.16, cream)
      m.tube([1.68, 0, 1.06], [1.78, 0, 0.2], 0.056, iron)
      m.tube([1.78, -0.1, 0.22], [1.78, 0.1, 0.22], 0.22, 0x253237)
    })
  })

function accessLadder(m: Mesh, ladder: typeof deckLadder) {
  const { x, y } = ladder
  m.material = 9
  m.sheet(x - 1.1, y - 0.32, 0.018, 2.2, 2.2, 0x858477)
  for (const s of [-1, 1]) {
    m.sheet(x + s * 0.94 - 0.06, y, 0.021, 0.12, 1.72, yellow)
    m.box(x + s * 0.383 - 0.12, y - 0.15, 0, 0.24, 0.3, 0.09, iron)
  }
  for (let i = 0; i < 7; i++) m.sheet(x - 0.8 + 0.24 * i, y + 1.54, 0.022, 0.16, 0.18, yellow)
  m.material = 8
  ladderFrame(m, ladder)
}

add(control.x, control.y, (m) => {
  const { x, y, deck, edge } = control
  m.material = 8
  m.box(x - 2.5, y - 2.5, 0, 5, 5, 10, cream)
  for (let i = 0; i < 3; i++) m.box(x - 2.53, y - 2.53, i * 3 + 2, 5.06, 5.06, 1, red)
  m.box(x - 1.55, y + 2.5, 0.85, 3.1, 0.12, 0.88, teal)
  at(m, x, y + 2.63, 1, Math.PI, () => lettering(m, 'TOWER', 0, 0, 0, 0.114))
  for (const h of [3.31, 6.31])
    for (const s of [-1, 1]) {
      m.box(x - 1.42, y + 2.51 * s - 0.03, h, 2.84, 0.06, 1.22, 0x274e65)
      m.box(x + 2.51 * s - 0.03, y - 1.42, h, 0.06, 2.84, 1.22, 0x274e65)
    }
  m.box(x - edge, y - edge, 10, edge * 2, edge * 2, deck - 10, iron)
  for (let i = 0; i < 4; i++) {
    at(m, x, y, deck, (i * Math.PI) / 2, () => {
      for (let k = -6; k < 6; k++) {
        if (!i && !k) continue
        m.box(k * 0.79 - 0.042, edge - 0.16, 0, 0.084, 0.084, 1, cream)
      }
      for (const h of [0.43, 0.92]) {
        if (i) m.box(-4.74, edge - 0.16, h, 9.48, 0.084, 0.08, yellow)
        else for (const s of [-4.74, 0.79]) m.box(s, edge - 0.16, h, 3.95, 0.084, 0.08, yellow)
      }
    })
  }
  accessLadder(m, cabLadder)
})
building(towerCab, (m) => {
  const { x, y, deck } = control
  m.material = 8
  m.box(x - 3, y - 3, 10.47, 6, 6, 2.63, 0x235075)
  for (const s of [-1, 1])
    for (let i = -3; i <= 3; i += 1.5) {
      m.box(x + 3 * s - 0.07, y + i - 0.07, 10.47, 0.14, 0.14, 2.63, cream)
      if (i) m.box(x + i - 0.07, y + 3 * s - 0.07, 10.47, 0.14, 0.14, 2.63, cream)
    }
  m.box(x - 3.3, y - 3.3, 13.1, 6.6, 6.6, 0.54, teal)
  m.cone(x, y, 13.64, 0.42, 0.39, 0.36, red)
  for (const s of [-1, 1]) at(m, x, y + 3 * s, deck, s > 0 ? 0 : Math.PI, () => entry(m, 0, teal))
})
add(rooftop.x, rooftop.y, (m) => {
  const { y } = rooftop, wall = loadingBay.x
  m.material = 9
  m.sheet(wall, loadingBay.y, 0.003, loadingBay.width, loadingBay.depth, 0x999787)
  for (const side of [-1, 1]) m.sheet(wall, y + side * 2.36 - 0.06, 0.012, 6, 0.12, yellow)
  accessLadder(m, deckLadder)
})
building(rescueBay, (m) => {
  const { x, y, z } = rooftop, a = deckHalf, wall = loadingBay.x
  m.material = 8
  m.box(x - a, y - a, 0, 2 * a, 2 * a, z - 1, 0xede2cb)
  for (const h of [1.8, 5.2]) m.box(x - a - 0.02, y - a - 0.02, h, 2 * a + 0.04, 2 * a + 0.04, 1.32, 0x284c65)
  for (const s of [-1, 1])
    for (let i = -9; i <= 9; i += 2) {
      m.box(x + s * a - 0.09, y + i - 0.09, 0, 0.18, 0.18, z - 1, teal)
      m.box(x + i - 0.09, y + s * a - 0.09, 0, 0.18, 0.18, z - 1, teal)
    }
  m.box(x - a, y - a, z - 1, a * 2, a * 2, 1, 0x758481)
  // The eastern service track ends at the freight shutter below the pad.
  m.box(wall + 0.08, y - 2.55, 0, 0.08, 5.1, 3.78, iron)
  at(m, wall, y, 0, rescueBay.turn, () => {
    rollerDoor(m, rescueShutter, 0, 0.21, 0.03, 1)
    entry(m, rescueShutter.doorX, teal)
  })
  at(m, x - a, y, 0, -rescueBay.turn, () => entry(m, 0, teal))
  m.box(wall + 0.15, y - 2.62, 3.62, 0.18, 5.24, 0.12, yellow)
  for (let i = 0; i < 18; i++)
    for (let j = 0; j < 18; j++)
      if (!i || !j || i === 17 || j === 17)
        m.sheet(x - a + i, y - a + j, z + 0.01, 1, 1, (i + j) % 2 ? cream : red)
  landingPad(m, rooftop)
})

// Low inflatable racing pylons mark the turns even during free flight.
for (const { x, y } of pylons)
  add(x, y, (m) => {
    m.material = 8
    for (let i = 0; i < 6; i++) m.cone(x, y, i, 1 - i / 8, 1 - (i + 1) / 8, 1, i % 2 ? red : cream)
  })

function tile(i: number, j: number) {
  const m: Tile = new Mesh()
  const u = i * tileSize,
    v = j * tileSize
  const size = Math.max(Math.abs(u + 32), Math.abs(v + 32)) < 168 ? 64 : 8
  for (let x = u; x < u + tileSize; x += size)
    for (let y = v; y < v + tileSize; y += size) {
      const a = hills(x, y),
        b = hills(x + size, y),
        c = hills(x + size, y + size),
        d = hills(x, y + size)
      const slope = Math.hypot(b - a, d - a) / size
      m.material = slope ? 11 : 1
      m.quad(
        [x, y, a],
        [x + size, y, b],
        [x + size, y + size, c],
        [x, y + size, d],
        (Math.min(255, Math.round(65 * slope)) << 16) | 0x8080,
      )
    }
  for (const part of parts.get(i * 2048 + j) ?? []) part(m)
  return m
}

function chart(c: CanvasRenderingContext2D, zoom: number) {
  c.save()
  c.fillStyle = '#617752'
  c.fillRect(-fieldLimit, -fieldLimit, 400, 400)
  c.fillStyle = '#697f56'
  for (let x = -196; x < 200; x += 22) c.fillRect(x, -200, 11, 400)
  c.strokeStyle = '#a69977'
  c.lineWidth = 2 * trackHalf
  for (const path of serviceTracks) {
    c.beginPath()
    for (const p of path) c.lineTo(p.x, p.y)
    c.stroke()
  }
  c.fillStyle = '#344745'
  for (let i = -4; i <= 4; i++)
    for (let j = -4; j <= 4; j++)
      for (const t of grove(i, j)) {
        if (Math.max(Math.abs(t.x), Math.abs(t.y)) > fieldLimit) continue
        c.beginPath()
        c.arc(t.x, t.y, 3.5, 0, 2 * Math.PI)
        c.fill()
      }
  c.fillStyle = '#bdb59a'
  c.fillRect(apron.left, apron.top, apron.right - apron.left, apron.bottom - apron.top)
  c.fillRect(loadingBay.x, loadingBay.y, loadingBay.width, loadingBay.depth)
  c.fillRect(-7, bravo.y, 14, 40)
  c.fillRect(-7, taxiway.top, 54, 14)
  c.fillStyle = '#394b50'
  c.fillRect(runway.x - runway.halfWidth, -runway.end, 22, 312)
  c.fillStyle = '#ffeac4'
  for (let y = -148; y < 150; y += 12) c.fillRect(runway.x - 0.8, y, 1.6, 6)
  for (const s of [-1, 1])
    for (let i = -3; i <= 3; i++) c.fillRect(runway.x + i * 2.5 - 0.7, s * 147 - 4, 1.4, 8)
  c.fillStyle = '#ceb080'
  c.fillRect(-8, 13, 30, 30)
  c.fillStyle = '#455c60'
  for (const l of hangars) c.fillRect(l.x - 10, l.y - 10.5, 20, 21)
  c.fillRect(readyRoom.x - 4, readyRoom.y - 3, 8, 6)
  c.fillRect(control.x - 3, control.y - 3, 6, 6)
  c.fillStyle = '#d5d3c2'
  c.fillRect(rooftop.x - 9, rooftop.y - 9, 18, 18)
  c.lineWidth = Math.max(1.2 / zoom, 0.75)
  c.strokeStyle = '#ffdc84'
  c.setLineDash([4, 4])
  c.beginPath()
  for (const p of [charlie, ...circuit, rooftop, home]) c.lineTo(p.x, p.y)
  c.stroke()
  c.setLineDash([])
  for (const p of trainingPads) {
    c.fillStyle = '#34494b'
    c.beginPath()
    c.arc(p.x, p.y, 6, 0, Math.PI * 2)
    c.fill()
    c.stroke()
  }
  if (zoom > 2) {
    c.textAlign = 'center'
    c.font = 'bold 7px system-ui'
    c.fillStyle = '#fff4d5'
    for (const [name, x, y] of [
      ['HANGARS', -51, -50],
      ['HIGH DECK', 106, 60],
      ['MEADOW', -107, 99],
      ['18', 58, -164],
      ['36', 58, 171],
      ['BRAVO', 0, -52],
      ['CHARLIE', 34, -52],
    ] as const)
      c.fillText(name, x, y)
  }
  c.restore()
}

export const airport: Region = {
  ...airfield,
  tile,
  tileSize,
  grove,
  chart,
  rooms: () => liveRooms([...facades.keys()], airfield.ground, (m, lot) => facades.get(lot)!(m)),
}
