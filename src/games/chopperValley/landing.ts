import { forecourt, riverside } from './district.ts'
import type { Point } from './flight.ts'
import type { Cell, Mesh } from './geometry.ts'
import { streetLevel } from './townPaving.ts'
import {
  apronPaving,
  turnPaving,
  riverCurb,
  clinicCurb,
  townNorth,
  townSouth,
  westCurb,
  dispatchCurb,
  hardstand,
  walk,
  walkway,
} from './riversidePaving.ts'

const paint = 0xefe7cb,
  concrete = 0xb7af98,
  asphalt = 0x4a5457

// Low precast kerbs, with a sloped face and a darker gutter along
// the road. Drop the ends flush with the crossing and the shoulders.
function curb(m: Mesh, path: number[][], turn = false) {
  const last = path.length - 1
  const closed = path[0] === path[last]
  const edge = path.map(([x, y], i) => {
    const [a, b] = path[i - 1] ?? path[closed ? last - 1 : 0]
    const [u, v] = path[i + 1] ?? path[closed ? 1 : last]
    const length = Math.hypot(u - a, v - b)
    const z = turn ? streetLevel : 0.003
    const top = !closed && (i === 0 || i === last) ? 0.014 : 0.104
    return (r: number, h: number): Point => [
      x + (r * (v - b)) / length,
      y - (r * (u - a)) / length,
      z + h * top,
    ]
  })
  for (let i = 1; i < edge.length; i++) {
    const a = edge[i - 1],
      b = edge[i]
    const strip = (l: number, r: number, low: number, high: number, color: number) =>
      m.quad(a(l, low), a(r, high), b(r, high), b(l, low), color)
    strip(-0.18, 0, 0.055, 0.055, 0x73736b)
    strip(0, 0.035, 0.055, 1, 0x938f7e)
    strip(0.035, 0.22, 1, 1, i % 2 ? 0xd1c9ae : 0xc5bea6)
    strip(0.22, 0.23, 1, -0.45, 0x948e7c)
  }
}

export function landing(cell: Cell) {
  const m = cell(10, 12)
  m.material = 3
  for (const tri of apronPaving) for (const [x, y] of tri) m.vertex([x, y, 0.003], 0x565f62)
  const turn = cell(33, 26)
  turn.material = 3
  for (const tri of turnPaving) for (const [x, y] of tri) turn.vertex([x, y, streetLevel], asphalt)
  curb(turn, townNorth, true)
  curb(turn, townSouth, true)
  curb(m, westCurb)
  curb(m, riverCurb)
  curb(m, clinicCurb.slice().reverse())

  // Keep the timber divider inside a continuous kerb with rounded ends.
  const island: number[][] = []
  for (const end of [1, -1]) {
    const cx = end === 1 ? 20.45 : 11
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10 - 0.5) * Math.PI
      island.push([cx + end * 0.44 * Math.cos(a), 11.86 + end * 0.44 * Math.sin(a)])
    }
  }
  for (let i = 0; i < island.length; i++) {
    const [x, y] = island[i],
      [u, v] = island[(i + 1) % island.length]
    m.vertex([15, 12, 0.082], 0x898952)
    m.vertex([x, y, 0.082], 0x898952)
    m.vertex([u, v, 0.082], 0x898952)
  }
  island.reverse()
  curb(m, [...island, island[0]])

  // A concrete hardstand links the loading bay to the service truck
  // and carries on around the west edge of the circular landing pad.
  const yard = cell(-12, 2)
  yard.material = 9
  for (const [x, y, u, v] of hardstand) yard.sheet(x, y, 0.003, u - x, v - y, 0x95927f)
  yard.material = 3
  for (const [x, y, u, v] of walk) yard.sheet(x, y, 0.003, u - x, v - y, concrete)
  for (let i = 0; i < 5; i++) yard.sheet(-21.42 + 1.69 * i, 9, 0.006, 0.024, 2.46, 0x918e80)
  for (let i = 0; i < 4; i++) yard.sheet(-22.83, 4.34 + 1.78 * i, 0.006, 1.38, 0.024, 0x918e80)
  curb(m, dispatchCurb)
  // The crossing only spans the road. The rest of the transfer to
  // Treatment is a wide, level footpath with a flush kerb at either end.
  const door = riverside.surgery.x, { left, bottom } = forecourt
  const { start, landing, veranda, end } = walkway
  const west = door - 1.68, east = door + 1.68
  m.sheet(door - 1.65, 5.5, 0.005, 3.3, 2.35, concrete)
  for (let i = 0; i < 9; i++) m.sheet(door - 1.42, 8.08 + .91*i, .008, 2.84, .46, paint)
  m.sheet(west, start, .006, east-west, bottom - start, concrete)
  for (let i = 1; i < 4; i++) m.sheet(west, start + i*(bottom - start)/4, .008, east-west, .024, 0x918e80)
  for (let i = 1; i < 11; i++) {
    const x = left + i * (end-left) / 11
    m.sheet(x, bottom + .24, .007, .023, landing-bottom-.24, 0x918e80)
    m.sheet(x, veranda, .007, .023, 2.78, 0x918e80)
  }
  m.sheet(door-3.2,(landing+veranda)/2,.007,6.4,.023,0x918e80)
  curb(m, [[left, bottom], [left, bottom-.64], [left, 16.5], [left, 15.88]])
  curb(m, [[west,start],[west,start+.5],[west,bottom-.68],[west-.18,bottom-.21],
    [west-.61,bottom],[left+.55,bottom],[left,bottom]])
  curb(m, [[7.2,bottom],[6.7,bottom],[east+.55,bottom],[east+.15,bottom-.17],
    [east,bottom-.59],[east,start+.5],[east,start]])
  curb(m, [[15,bottom],[14.48,bottom],[9.32,bottom],[8.78,bottom]])
  // White lines and wheel stops identify the two public spaces.
  for (let i = 0; i < 3; i++) m.sheet(left+.45+i*2.8,bottom-5.25,.008,.10,4.84,paint)
  for (let i = 0; i < 2; i++) m.box(left+1+i*2.8,bottom-.87,.006,1.8,.17,.105,concrete)
}
