import { springLevel } from './lostTimber.ts'
import { lostTimber } from './lostTimberModels.ts'
import { drawWireMarkers, drawWires, gridModels, wireMarker } from './powerModels.ts'
import { glazedLeaf } from './buildings/glazing.ts'
import type { Part } from './foreground.ts'
import type { Entrance } from './buildings/entrances.ts'
import { hospitalGarden, gardenGate } from './district.ts'
import { loadingPad } from './dispatchBay.ts'
import { onAccess } from './riversidePaving.ts'
import { finch } from './finch.ts'
import { servicePanel, stabiliser, turbine } from './aircraftFittings.ts'
import { trainer, utilityShip, utilitySkids } from './aircraft.ts'
import { drawGenerator } from './generatorModel.ts'
import { hospitalEntrance } from './shopWindows.ts'
import { lettering } from './lettering.ts'
import { searchLamp } from './lights.ts'
import { drawLifeline } from './abseil.ts'
import { drawShaftLine } from './rappel.ts'
import { centreDeck, crossingState, footbridge, suspension } from './footbridge.ts'
import { oldCrossings } from './oldCrossings.ts'
import { buildings, door } from './buildings/inventory.ts'
import { at } from './buildings/axes.ts'
import { cabinPump, pump, pumpHeight } from './hose.ts'
import { drawHose } from './hoseModel.ts'
import type { StaticVehicle } from './region.ts'
import { drawDoors, takeGlass } from './doors.ts'
import { distantPaint } from './vehicles.ts'
import { inFrame, localScale } from './visibility.ts'
import { cattleModels, drawCattle } from './cattle.ts'
import { panels, shell } from './forms.ts'
import { mineTrail } from './mineModel.ts'
import { accessGear } from './access.ts'
import { aircraftCabin, drawCabin } from './cabin.ts'
import { fleetModels, movement } from './life.ts'
import { township } from './town.ts'
import { summerTimber, yards } from './yards.ts'
import { bladeFinish } from './finishes.ts'
import { restored } from './livery.ts'
import { donorDoor, tiredShip, weather } from './weathering.ts'
import { insetWindow, windowedBox } from './buildings/windows.ts'
import { shutterPanel, sideLights } from './buildings/shutter.ts'
import { jetty, spillway, anglingDeck } from './river.ts'
import { debris, atmosphere } from './effects.ts'
import { bootTrail } from './snow.ts'
import type { View } from './view.ts'
import { activity } from './crew.ts'
import { basis, rotorRadius } from './flight.ts'
import type { Flight, Point } from './flight.ts'
import type { Site } from './region.ts'
import {
  bank,
  bridge,
  bridgePiles,
  porchDoor,
  doorCap,
  creek,
  houses,
  pads,
  randomStream,
  alongLane,
  alongPath,
  insideField,
  riverBank,
  canyonRock,
} from './valley.ts'

import { bakeSurface, surfaceIndex } from './surface.ts'
import { cliffDiagonal, columns, contours, cut, reachColumns, reachContours, springs, springColumns, springContours, terrainHeight, treeLine } from './relief.ts'
import { flowPaint, mouth, riverLevel, sink } from './canyon.ts'
import { dam } from './lake.ts'
import { lakeShore } from './lakeShore.ts'
import { tunnel } from './blackwood.ts'
import { camp } from './camp.ts'
import { freightYard } from './freightYard.ts'
import { treeModel, treeStride } from './treeModels.ts'
import { barn, station, stone, tussock } from './scenery.ts'
import { roofDrop } from './roofs.ts'
const tau = 2 * Math.PI
export type OverhangSide = 'front' | 'rear'
// Give each support its own sightline. A post in front of the pilot
// can hide them even when the porch roof and the rest of the house don't.
export type OverhangGroup = OverhangSide | `post-${number}`
export class Mesh {
  data: number[] = []
  // A cell may also contain roads, trees and other objects between crops.
  // Copy those unchanged and replace only the span just drawn.
  distantCrops?: { mesh: Mesh; through: number }
  cropDetail(start: number, draw: (mesh: Mesh) => void) {
    const far = this.distantCrops ??= { mesh: new Mesh(), through: 0 }
    for (let i = far.through; i < start; i++) far.mesh.data.push(this.data[i])
    draw(far.mesh)
    far.through = this.data.length
  }
  entrances?: Entrance[]
  overhangs?: { from: number; to: number; group: OverhangGroup }[]
  recesses?: { from: number; to: number }[]
  // Recessed glazing belongs to the outside even where it sits inside
  // the room footprint. Keep it intact when the entrance opens.
  recess(from: number) {
    this.recesses ??= []
    this.recesses.push({ from, to: this.data.length })
  }
  // Record complete overhead assemblies, including their underside,
  // hardware and painted markings. Offsets use the same units as hinges.
  overhang(from: number, group: OverhangGroup = 'front') {
    if (from === this.data.length) return
    this.overhangs ??= []
    this.overhangs.push({ from, to: this.data.length, group })
  }
  // A zero turn marks a roll-up door. Store offsets into the original
  // mesh so paint, hardware, panes and night lighting move together.
  hinge(from: number, pivot: Point, turn: number) {
    if (this.data.length === from) return
    this.entrances ??= []
    this.entrances.push({ from, to: this.data.length, pivot: this.transform(pivot), turn })
  }
  parts: Part[] = []
  // Record whole objects in vertex units for the foreground pass.
  part(start: number, key: object = {}, end = this.data.length, vehicle?: Part['vehicle']) {
    if (end > start) this.parts.push({ first: start / 5, end: end / 5, key, vehicle })
  }
  object(draw: () => void) {
    const start = this.data.length
    draw()
    this.part(start)
  }
  // Baked and close-up meshes retain full proportions. The live pass sets
  // the pixel scale of the world buffer, independent of CSS and HUD size.
  pixelsPerMetre = Infinity
  // Roof-off rooms are only seen from above, including in the shadow pass.
  boxUndersides = true
  transform = (p: Point) => p
  material = 0
  vertex(p: Point, color: number) {
    const [x, y, z] = this.transform(p)
    this.write(x, y, z, color, this.material)
  }
  write(x: number, y: number, z: number, color: number, material: number) {
    this.data.push(x, y, z, color, material)
  }
  // Stamp a baked local mesh using three transformed unit vectors. Avoid
  // re-lofting the cabin or allocating a point for every vertex each tick.
  stamp(mesh: Mesh) {
    if (mesh.recesses) {
      const offset = this.data.length
      this.recesses ??= []
      for (const { from, to } of mesh.recesses)
        this.recesses.push({ from: offset + from, to: offset + to })
    }
    if (mesh.overhangs) {
      const offset = this.data.length
      this.overhangs ??= []
      for (const { from, to, group } of mesh.overhangs)
        this.overhangs.push({ from: offset + from, to: offset + to, group })
    }
    // Keep the hinges attached to the correct leaves when a house is
    // instanced on a rotated lot.
    if (mesh.entrances) {
      const offset = this.data.length
      for (const e of mesh.entrances) {
        this.entrances ??= []
        this.entrances.push({ ...e, pivot: this.transform(e.pivot), from: offset + e.from, to: offset + e.to })
      }
    }
    this.stampVertices(mesh.data)
  }
  stampVertices(data: number[] | Float32Array) {
    const [x, y, z] = this.transform([0, 0, 0])
    const [a, b, c] = this.transform([1, 0, 0]),
      [d, e, f] = this.transform([0, 1, 0]),
      [g, h, j] = this.transform([0, 0, 1])
    for (let i = 0; i < data.length; i += 5) {
      const l = data[i],
        r = data[i + 1],
        t = data[i + 2]
      this.write(
        x + l * (a - x) + r * (d - x) + t * (g - x),
        y + l * (b - y) + r * (e - y) + t * (h - y),
        z + l * (c - z) + r * (f - z) + t * (j - z),
        data[i + 3],
        data[i + 4],
      )
    }
  }
  quad(a: Point, b: Point, c: Point, d: Point, color: number) {
    for (const p of [a, b, c, c, d, a]) this.vertex(p, color)
  }
  sheet(x: number, y: number, z: number, w: number, d: number, color: number) {
    this.quad([x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z], color)
  }
  box(x: number, y: number, z: number, w: number, d: number, h: number, color: number) {
    const start = this.data.length
    this.sheet(x, y, z + h, w, d, color)
    if (this.boxUndersides) this.sheet(x, y, z, w, d, color)
    const corners = [
      [x, y],
      [x + w, y],
      [x + w, y + d],
      [x, y + d],
    ]
    corners.forEach(([a, b], i) => {
      const [c, e] = corners[(i + 1) % 4]
      this.quad([a, b, z], [c, e, z], [c, e, z + h], [a, b, z + h], color)
    })
    if (this.data.length > start && (h > 0.5 || (w > 0.8 && d > 0.8))) this.part(start)
  }
  // Octagonal tube between two local points, used for skids, struts and wheels.
  tube(a: Point, b: Point, r: number, color: number, n = 8) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2]
    const len = Math.hypot(dx, dy, dz),
      flat = Math.hypot(dx, dy)
    const ux = flat ? dy / flat : 1,
      uy = flat ? -dx / flat : 0
    const p = (o: Point, i: number): Point => {
      const c = r * Math.cos((i * tau) / n),
        s = (r * Math.sin((i * tau) / n)) / len
      return [o[0] + ux * c - uy * dz * s, o[1] + uy * c + ux * dz * s, o[2] + (dx * uy - dy * ux) * s]
    }
    for (let i = 0; i < n; i++) {
      this.quad(p(a, i), p(b, i), p(b, i + 1), p(a, i + 1), color)
      for (const o of [a, b]) {
        this.vertex(o, color)
        this.vertex(p(o, i), color)
        this.vertex(p(o, i + 1), color)
      }
    }
  }
  cone(x: number, y: number, z: number, r: number, top: number, h: number, color: number, n = 7, aspect = 1) {
    const p = (i: number, r: number, z: number): Point => [
      x + r * Math.cos((tau * i) / n),
      y + aspect * r * Math.sin((tau * i) / n),
      z,
    ]
    for (let i = 0; i < n; i++) {
      if (top > 0) {
        this.quad(p(i, r, z), p(i + 1, r, z), p(i + 1, top, z + h), p(i, top, z + h), color)
        this.vertex(p(i, top, z + h), color)
        this.vertex(p(i + 1, top, z + h), color)
      } else {
        this.vertex(p(i, r, z), color)
        this.vertex(p(i + 1, r, z), color)
      }
      this.vertex([x, y, z + h], color)
    }
  }
}

// A streamed tile keeps the opaque vehicle in its scenery batch. Save
// only the panes and their placement for the shared translucent pass.
export function parkVehicle(tile: Mesh, site: StaticVehicle, model: Mesh) {
  site.glass = takeGlass(Mesh, model)
  site.glass.transform = tile.transform
  const start = tile.data.length
  tile.stamp(model)
  tile.part(start, site)
}

// One growable staging buffer for all moving geometry. The renderer
// consumes each view immediately, before the next frame reuses its storage.
export class LiveMesh extends Mesh {
  buffer = new Float32Array(65536)
  length = 0
  solidLength = 0
  shadowLength = 0
  aircraftStart = 0
  aircraftShell = 0
  rotorStart = 0
  // Contiguous lower and upper storey actors, only during a stair crossing.
  storeyStart = 0
  storeyEnd = 0
  upperStoreyEnd = 0
  truckStart = 0
  truckEnd = 0
  // One tracked subject at a time. Reuse its posed triangles, including
  // any distance simplification, for the mission outline.
  subject?: object
  subjectStart = 0
  subjectEnd = 0
  markSubject(key: object, start: number) {
    if (this.subject !== key) return
    this.subjectStart = start
    this.subjectEnd = this.length
  }
  pilotStart = 0
  bodyStart = 0
  torsoEnd = 0
  chest: Point = [0, 0, 0]
  head: Point = [0, 0, 0]
  headlamp?: { origin: Point; target: Point; power: number }
  pilotEnd = 0
  readonly soles = new Float32Array(12)
  readonly drawFootprints = bootTrail(this)
  // Copy a stationary world-space batch without rebuilding vertices or
  // applying a model transform. The caller owns visibility and order.
  appendWorld(vertices: Float32Array) {
    const end = this.length + vertices.length
    if (end > this.buffer.length) {
      const next = new Float32Array(Math.max(end, this.buffer.length * 2))
      next.set(this.buffer)
      this.buffer = next
    }
    this.buffer.set(vertices, this.length)
    this.length = end
  }
  override write(x: number, y: number, z: number, color: number, material: number) {
    if (this.length + 5 > this.buffer.length) {
      const next = new Float32Array(this.buffer.length * 2)
      next.set(this.buffer)
      this.buffer = next
    }
    const a = this.buffer
    a[this.length++] = x
    a[this.length++] = y
    a[this.length++] = z
    a[this.length++] = color
    a[this.length++] = material
  }
}

// Detail 0 is always visible. Detail 1 is for close work.
export type Cell = (x: number, y: number, detail?: number) => Mesh
export function landscape(marks = bakeSurface()) {
  const cells = new Map<string, { x: number; y: number; m: Mesh; detail: number }>()
  function cell(x: number, y: number, detail = 0) {
    // Divide subpixel ground cover into four deterministic distance bands.
    // Group by band at upload so each pass can stop at the first hidden one.
    if (detail) detail = 1 + ((Math.floor(x * 17) ^ Math.floor(y * 13)) & 3)
    const a = Math.round(x / 32) * 32,
      b = Math.round(y / 32) * 32,
      key = a + ',' + b + ',' + detail
    if (!cells.has(key)) cells.set(key, { x: a, y: b, m: new Mesh(), detail })
    return cells.get(key)!.m
  }
  const bed = riverBank()
  const random = randomStream(bed.seed)
  function land(columns: number[], contours: number[], patch?: typeof cut) {
    const fine = patch === cut
    // The creek has its own fine banks. Lay the folded ridges over the
    // two grass strips only where the ground rises above them.
    const grid = contours.map((y) => Float32Array.from(columns, (x) => terrainHeight(x, y)))
    // Bake slope, shelter and side light into the existing paint bytes.
    // Concave shelves catch snow and convex ribs stay wind-scoured. The
    // broader sample picks up gullies without a per-frame horizon search.
    const slopes = grid.map((row, j) =>
      row.map((z, i) => {
        const a = Math.max(0, i - 1),
          b = Math.min(row.length - 1, i + 1)
        const u = Math.max(0, j - 1),
          v = Math.min(grid.length - 1, j + 1)
        let dx = (row[b] - row[a]) / (columns[b] - columns[a])
        let dy = (grid[v][i] - grid[u][i]) / (contours[v] - contours[u])
        // The narrow grid can trace a diagonal wall as a row of teeth.
        // Estimate its exposure across four squares, preserving the
        // local grade on the walking benches.
        if (fine && z > 25 && i >= 2 && i + 2 < row.length && j >= 2 && j + 2 < grid.length) {
          const n = grid[j - 2], s = grid[j + 2]
          const wideX = (n[i+2] - n[i-2] + s[i+2] - s[i-2] + 2 * (row[i+2] - row[i-2])) / (16 * cut.step)
          const wideY = (s[i+2] - n[i+2] + s[i-2] - n[i-2] + 2 * (s[i] - n[i])) / (16 * cut.step)
          const blend = Math.max(0, Math.min(.91, (dx * dx + dy * dy - .12) * 1.66, (z - 25) * .05))
          dx += (wideX - dx) * blend
          dy += (wideY - dy) * blend
        }
        const basin = (row[a] + row[b] + grid[u][i] + grid[v][i]) * 0.25 - z
        // The two faces of a knife edge can average to a level field.
        // Keep snow off the sharp fold, even when its mean slope is zero.
        const fold = fine ? basin * Math.min(1, Math.max(0, (z - treeLine) / 12)) : 0
        const slope = Math.sqrt(1 + dx * dx + dy * dy + fold * fold)
        const ravine =
          (row[Math.max(0, i - 3)] +
            row[Math.min(i + 3, row.length - 1)] +
            grid[Math.max(0, j - 3)][i] +
            grid[Math.min(j + 3, grid.length - 1)][i]) *
            0.25 -
          z
        const shade = (dx * 0.44 + dy * 0.3) / slope
        const byte = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 255)
        return (byte(1 - 1 / slope) << 16) | (byte(0.5 + 0.059 * basin + 0.016 * ravine) << 8) | byte(0.5 + shade)
      }),
    )
    for (let j = 1; j < contours.length; j++) {
      const y = contours[j - 1],
        v = contours[j]
      for (let i = 1; i < columns.length; i++) {
        const x = columns[i - 1],
          u = columns[i]
        const a = grid[j - 1][i - 1],
          b = grid[j - 1][i],
          c = grid[j][i],
          d = grid[j][i - 1]
        const height = Math.max(a, b, c, d)
        if (y === 640 && x >= tunnel.x - 8 && u <= tunnel.x + 8) continue
        // The two high-resolution surveys occupy separate bands of rows.
        const inset = v < springs.top ? cut : springs
        if (!patch && x >= inset.left && x < inset.right && y >= inset.top && y < inset.bottom) continue
        if (y >= -64 && y < 32 && x >= dam.x && x < mouth && !height) continue
        const m = cell((x + u) / 2, (y + v) / 2)
        if (patch === springs && Math.min(a, b, c, d) < springLevel) {
          // Actual underwater terrain supplies interpolated depth, as at the dam.
          const tint = (z: number) => Math.round(Math.max(0, Math.min(1, (z - springLevel + 2) / 3)) * 255) << 16
          m.write(x, y, springLevel, tint(a), 2)
          m.write(u, y, springLevel, tint(b), 2)
          m.write(u, v, springLevel, tint(c), 2)
          m.write(u, v, springLevel, tint(c), 2)
          m.write(x, v, springLevel, tint(d), 2)
          m.write(x, y, springLevel, tint(a), 2)
        } else if (fine && x < sink && (Math.min(a, d) < riverLevel(x) || Math.min(b, c) < riverLevel(u))) {
          m.material = 2
          const near = riverLevel(x), far = riverLevel(u)
          const nw = flowPaint(x, y, near - a), ne = flowPaint(u, y, far - b)
          const se = flowPaint(u, v, far - c), sw = flowPaint(x, v, near - d)
          m.write(x, y, near, nw, 2)
          m.write(u, y, far, ne, 2)
          m.write(u, v, far, se, 2)
          m.write(u, v, far, se, 2)
          m.write(x, v, near, sw, 2)
          m.write(x, y, near, nw, 2)
        } else if (x < dam.x && Math.min(a, b, c, d) < dam.pool) {
          // The two submerged triangles supply depth at the exact same
          // diagonal as the bank. Stop the last strip inside the dam wall.
          const right = Math.min(u, dam.x)
          const color = (z: number) => Math.round(Math.max(0, Math.min(1, (z - dam.pool + 12) / 32)) * 255) << 16
          m.material = 2
          m.vertex([x, y, dam.pool], color(a))
          m.vertex([right, y, dam.pool], color(b))
          m.vertex([right, v, dam.pool], color(c))
          m.vertex([right, v, dam.pool], color(c))
          m.vertex([x, v, dam.pool], color(d))
          m.vertex([x, y, dam.pool], color(a))
        }
        m.material = height ? 11 : 1
        const nw = slopes[j - 1][i - 1], ne = slopes[j - 1][i]
        const se = slopes[j][i], sw = slopes[j][i - 1]
        if (fine && cliffDiagonal(a, b, c, d)) {
          m.write(x,y,a,nw,m.material)
          m.write(u,y,b,ne,m.material)
          m.write(x,v,d,sw,m.material)
          m.write(x,v,d,sw,m.material)
          m.write(u,y,b,ne,m.material)
          m.write(u,v,c,se,m.material)
          continue
        }
        // Stitch each fine vertex into the coarser neighbour so the
        // two meshes share an edge even at the near plane. Keep the
        // original diagonal and collision plane on both sides.
        const along = !patch && x >= inset.left && u <= inset.right
        const across = !patch && y >= inset.top && v <= inset.bottom
        if (along && y === inset.bottom) stitch(m, inset.step, [x,y,a,nw], [u,y,b,ne], [u,v,c,se])
        else if (across && u === inset.left) stitch(m, inset.step, [u,y,b,ne], [u,v,c,se], [x,y,a,nw])
        else {
          m.write(x,y,a,nw,m.material)
          m.write(u,y,b,ne,m.material)
          m.write(u,v,c,se,m.material)
        }
        if (along && v === inset.top) stitch(m, inset.step, [u,v,c,se], [x,v,d,sw], [x,y,a,nw])
        else if (across && x === inset.right) stitch(m, inset.step, [x,v,d,sw], [x,y,a,nw], [u,v,c,se])
        else {
          m.write(u,v,c,se,m.material)
          m.write(x,v,d,sw,m.material)
          m.write(x,y,a,nw,m.material)
        }
      }
    }
  }
  function stitch(m: Mesh, step: number, a: number[], b: number[], corner: number[]) {
    const n = (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1])) / step
    let last = a
    for (let i = 1; i <= n; i++) {
      const t = i / n
      const blend = (k: number) => a[k] + (b[k] - a[k]) * t
      const color = (k: number) => Math.round(((a[3] >> k) & 255) * (1 - t) + ((b[3] >> k) & 255) * t) << k
      const next = [blend(0), blend(1), blend(2), color(16) | color(8) | color(0)]
      for (const p of [last, next, corner]) m.write(p[0], p[1], p[2], p[3], m.material)
      last = next
    }
  }
  land(columns, contours)
  land(reachColumns, reachContours, cut)
  land(springColumns, springContours, springs)
  for (let x = dam.x; x < mouth; x++) {
    const shore = (x: number, s: number, r: number, z: number): Point => [x, creek(x) + s * (bank(x) + r), z]
    const water = cell(x, creek(x))
    water.material = 2
    // Interpolated red encodes the cross-stream position, bank to bank.
    for (const [dx, s] of [
      [0, -1],
      [1, -1],
      [1, 1],
      [1, 1],
      [0, 1],
      [0, -1],
    ])
      water.vertex(shore(x + dx, s, 0, -1), s === 1 ? 0xff0000 : 0)
    for (const s of [-1, 1]) {
      const m = cell(x, creek(x) + s * bank(x))
      m.material = 20
      m.quad(shore(x, s, 0, -1), shore(x + 1, s, 0, -1), shore(x + 1, s, 2, 0), shore(x, s, 2, 0), 0xb09a77)
      const grass = cell(x, s === 1 ? 0 : -50)
      grass.material = 1
      grass.quad(
        shore(x, s, 2, 0),
        shore(x + 1, s, 2, 0),
        [x + 1, s === 1 ? 32 : -64, 0],
        [x, s === 1 ? 32 : -64, 0],
        0x90905d,
      )
    }
  }
  for (const b of bed.rocks) {
    const m = cell(b.x, b.y, b.r > 0.94 ? 0 : 1)
    const start = m.data.length
    m.material = 0
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6
      m.quad(b.base[i], b.base[j], b.rim[j], b.rim[i], b.color)
      m.vertex(b.rim[i], b.color)
      m.vertex(b.rim[j], b.color)
      m.vertex(b.crown, b.color)
    }
    m.part(start)
  }
  for (const { x, y, r, seed } of bed.tufts) tussock(cell(x, y, 1), x, y, r, randomStream(seed))
  // Talus follows the toe of the bluff. Keep the upper surface close to
  // the collision mesh so a low approach never cuts through a boulder.
  const rubble = randomStream(278)
  for (const [cx, cy, r] of [
    [-178, -128, 93],
    [-705, -27, 78],
  ]) {
    for (let i = 0; i < 2050; i++) {
      const a = cx + r * (2 * rubble() - 1),
        b = cy + r * (2 * rubble() - 1)
      const z = terrainHeight(a, b)
      if (z < 0.12 || z > 18 || alongLane(a, b) || alongPath(a,b) || Math.abs(b - creek(a)) < bank(a) + 5) continue
      const gradient = Math.hypot(
        terrainHeight(a + 2, b) - terrainHeight(a - 2, b),
        terrainHeight(a, b + 2) - terrainHeight(a, b - 2),
      )
      if (gradient < 1.1 || gradient > 5.6) continue
      const radius = 0.36 + rubble() ** 2 * 1.34
      const stoneMesh = cell(a, b, radius < 0.67 ? 1 : 0)
      stone(
        stoneMesh,
        a,
        b,
        z - radius * 0.78,
        radius,
        radius * 0.99,
        [0x96938a, 0x86837d, 0x787774][i % 3],
        rubble,
      )
    }
  }
  spillway(cell)
  lakeShore(cell)
  canyonRock.draw(cell)
  suspension(cell)
  oldCrossings(cell)
  anglingDeck(cell)
  jetty(cell(1, -17))
  accessGear(cell)
  mineTrail(cell, terrainHeight)
  station(cell)
  freightYard(cell)
  camp(cell)
  lostTimber(cell)
  gridModels(cell)
  yards(cell)
  // Main Street roofs share the interior cutaway pass with the cottages.
  township(cell, false)
  const { x: bx, y: by, length: l, height: h } = bridge
  const deck = cell(bx, by)
  const start = deck.data.length
  deck.material = 0
  deck.box(bx - 3, by - l / 2, h - 0.45, 6, l, 0.4, 0x563d29)
  const boards = randomStream(196)
  const timber = [0xb28e68, 0xb9946c, 0xa88661, 0xb08c66]
  // The subdeck closes the seams. Only the top of each board is exposed.
  for (let i = 0; i < l * 2; i++)
    deck.sheet(bx - 3, by - l / 2 + i * 0.5, h, 6, 0.5, timber[Math.floor(boards() * timber.length)])
  for (const side of [-1, 1]) {
    const x = bx + side * 2.89
    deck.box(x - 0.093, by - l / 2, h, 0.186, l, 0.115, 0x86654b)
    deck.box(x - 0.094, by - l / 2, h + 0.515, 0.188, l, 0.156, 0xc19869)
    deck.box(x - 0.114, by - l / 2, h - 0.175, 0.228, l, 0.173, 0x725139)
    for (let j = 1; j < 10; j++) {
      const y = by - l / 2 + (j * l) / 10
      deck.box(x - 0.087, y - 0.103, h, 0.174, 0.206, 0.534, 0x78563b)
    }
    for (const end of [-1, 1]) {
      const y = by + (end * l) / 2
      deck.box(x - 0.142, y - 0.16, h, 0.284, 0.32, 0.974, 0x795537)
      deck.box(x - 0.148, y - 0.164, h + 0.847, 0.296, 0.328, 0.135, 0xffebba)
      deck.box(x - 0.139, y + end * 0.175 - 0.013, h + 0.21, 0.278, 0.026, 0.597, 0xffb524)
      const p = (dx: number, z: number): Point => [x + dx * side, y + end * 0.195, h + z]
      for (const z of [0.22, 0.489])
        deck.quad(p(-0.139, z), p(0.139, z + 0.174), p(0.139, z + 0.297), p(-0.139, z + 0.123), 0x333638)
    }
  }
  deck.part(start, bridge)
  for (const s of [-1, 1]) {
    const y = by + (s * l) / 2
    const ramp = deck.data.length
    // The south approach is sealed to the timber. The north bank stays gravel.
    // The 6 m ramp uses the middle 6 m of the 6.9 m road (red 17 to 238).
    // A low timber cheek closes the gap beneath the raised shoulder.
    deck.material = 1
    deck.quad([bx - 3, y, h], [bx + 3, y, h], [bx + 3, y + 4 * s, .001], [bx - 3, y + 4 * s, .001], 0)
    deck.material = 19
    for (const [dx, end] of [
      [-1, 0],
      [1, 0],
      [1, 1],
      [1, 1],
      [-1, 1],
      [-1, 0],
    ])
      deck.vertex([bx + 3 * dx, y + 4 * end * s, end ? (s > 0 ? .003 : .024) : h + .017], (dx === 1 ? 0xeeff00 : 0x11ff00) | (s > 0 ? 128 : 255))
    deck.material = 0
    for (const side of [-1, 1]) {
      const x = bx + side * 2.94
      deck.quad([x, y, h], [x, y + 4 * s, 0.004], [x, y + 4 * s, -0.08], [x, y, -0.08], 0x775638)
    }
    deck.part(ramp)
  }
  for (const { x, y, half } of bridgePiles)
    deck.box(x - half, y - half, -1.1, 2 * half, 2 * half, 1.5, 0x674934)
  for (const pad of pads)
    if (!pad.surface || pad.corners) landingPad(cell(pad.x, pad.y), pad)
  for (let i = 0; i < 6300; i++) {
    const x = random() * 450 - 225,
      y = random() * 450 - 225
    if (
      Math.abs(y - creek(x)) < bank(x) + 2 ||
      alongLane(x, y) ||
      terrainHeight(x, y) > 0 ||
      insideField(x, y) ||
      marks[surfaceIndex(x, y) + 1] > 80 ||
      pads.some((p) => Math.hypot(x - p.x, y - p.y) < 8)
    )
      continue
    const m = cell(x, y, 1),
      r = 0.18 + random() * 0.35,
      start = m.data.length
    m.material = 0
    if (random() < 0.44) {
      for (let j = 0; j < 4; j++) tussock(m, x + (random() - 0.5) * 1.5, y + (random() - 0.5) * 1.4, r, random)
    } else if (random() < 0.35) {
      stone(m, x, y, -0.05, r, r * 0.75, 0x91826b, random)
    }
    // Consume the same seeded cluster whether or not the yard covers it.
    if (onAccess(x, y) ||
        (x > hospitalGarden.left - 2 && x < hospitalGarden.right + 2 && y > 13 && y < gardenGate[1]) ||
        (x > loadingPad.left - .6 && x < loadingPad.right + .6 && y > loadingPad.top - .6 && y < loadingPad.bottom + .6))
      m.data.length = start
  }
  return [...cells.values()].filter(({ m }) => m.data.length)
}

// Keep the two thin draw layers clear of terrain without adding a step
// to the flight or walking simulation. Boots meet the finished surface.
const padDeck = 0.007
export function riversideBuilding(m: Mesh, house: (typeof houses)[number]) {
  const { x, y, lot } = house
  at(m, x, y, lot.z, lot.turn, () => riversideFacade(m, house))
}

function riversideFacade(m: Mesh, { w, d, h, use, lot }: (typeof houses)[number]) {
  const x = 0, y = 0
  m.material = 8
  const mill = use === 'sawmill'
  const windows = lot.envelope!.windows!
  if (mill) {
    windowedBox(m, windows, x - w / 2, y - d / 2, 0, w, d, h - 0.2, 0xb49978)
    m.box(x - w / 2 - 0.18, y - d / 2 - 0.18, h - 0.22, w + 0.36, d + 0.36, 0.22, 0x777c72)
    // The personnel entrance sits below the clerestory, beside the
    // loading shutter. Match the yellow trail on the sorting floor.
    at(m, 0, d / 2, 2.44, Math.PI, () => {
      m.box(-2.5, -.165, 0, 5, .18, .86, 0x13504c)
      m.box(-2.52, -.19, .79, 5.04, .22, .08, 0xffb528)
      lettering(m, 'COLE TIMBER', 0, -.19, .14, .105, 0xfff2c6)
    })
  } else barn(m, x, y, w, d, h, use, windows)
  if (use === 'surgery') hospitalEntrance(m, d / 2)
  for (const pane of windows) {
    const front = pane.turn === 0, high = pane.z > 3
    const hospital = front && use === 'surgery'
    at(m, pane.x, pane.y, 0, pane.turn, () => {
      insetWindow(m, pane, {
        trim: hospital ? 0x417870 : high ? 0xb7baae : 0xe5d4af,
        glass: high ? 0x35515a : front ? 0x31515a : 0x2c4649,
        glint: front && !high ? 0x54737a : undefined,
      })
    })
  }
  // One upright wraps each corner. Stop the plinth and header at its
  // inside edge so neither end face lies in the plane of the gable wall.
  const post = 0.15, span = w - post
  const postHeight = h - (mill ? 0.18 : roofDrop)
  for (const side of [-1, 1]) {
    const wall = y + side * d / 2
    for (const end of [-1, 1])
      m.box(x + end * w / 2 - post / 2, wall - post / 2, 0, post, post, postHeight, 0x775941)
    const back = wall + side * 0.02
    m.box(x - span / 2, back - 0.064, 0.08, span, 0.128, 0.41, 0x706852)
    m.box(x - span / 2, back - 0.12, mill ? h - 0.48 : h - 1.39, span, 0.24, 0.17, 0x655242)
    if (mill && side < 0) {
      // A rail carries the high lights. Their spacing differs from the
      // ground floor so the posts cannot run through both rows.
      const lights = windows.filter(p => p.turn === Math.PI && p.z > 3)
      const rail = lights[0].z - .24
      m.box(-span / 2, back - .1, rail, span, .2, .16, 0x775941)
      for (let a = -w / 2 + 2.23; a < w / 2 - post; a += 2.1) {
        if (Math.abs(a + 1 - (lot.envelope?.rearX ?? 0)) < 1.82) continue
        m.box(x + a, back - .09, .14, .1, .18, rail - .14, 0x9d8264)
      }
      for (let i = 1; i < lights.length; i++) {
        const centre = (lights[i - 1].x + lights[i].x) / 2
        m.box(centre - .05, back - .09, rail + .16, .1, .18, h - .64 - rail, 0x9d8264)
      }
    }
  }
  // Visitors and the pilot use the same two thresholds. Each opening
  // sits between posts and the shopfront stock, clear of the side shutter.
  for (const side of [-1, 1]) {
    const front = y + side * d/2
    const n = side === 1 && !buildings[lot.id].bay && ['Community','Main Street'].includes(buildings[lot.id].group) ? 2 : 1
    const width = n * door.width
    const center = side === 1 ? x : x + (lot.envelope?.rearX ?? 0)
    m.box(center-width/2-.071, front-.106, 0,width+.142,.212,2.24,0xefe4ca)
    for (let i=0;i<n;i++) {
      const u=center-width/2+i*door.width
      const from = m.data.length
      glazedLeaf(m, u, front+side*.142-.039, .043, door.width, .078, 2.11,
        buildings[lot.id].trim, .11, 1.08, .85, 0x3e6271)
      m.box(u+(i?.09:door.width-.19),front+side*.165-.089,.88,.10,.178,.06,0xefba57)
      m.hinge(from, [u + (i ? door.width : 0), front + side * .142, 0], i ? -side : side)
    }
  }
  if (porchDoor(use)) {
    // Two short timber knees carry the hood over the little side window.
    for (const side of [-1, 1]) {
      const u = x + w / 2, v = y + side * (doorCap.width / 2 - .19)
      m.tube([u, v, doorCap.height - .47], [u + doorCap.depth - .07, v, doorCap.height - .15], .055, 0x775941, 4)
    }
    m.box(
      x + w / 2,
      y - doorCap.width / 2,
      doorCap.height - 0.16,
      doorCap.depth,
      doorCap.width,
      0.16,
      0xf1ddac,
    )
    return
  }
  m.box(x + w / 2, y - 1.6, 2.89, 0.31, 3.2, 0.13, 0x785b42)
  at(m, x + w / 2 + .035, y, 0, -Math.PI / 2, () => shutterPanel(m, 0, 0, 0, 3, 2.8, 0x526c69, sideLights))
  m.box(x + w / 2, y - 1.49, 0.05, 0.093, 2.98, 0.16, 0x8b9487)
}


export const padPaint = 0.009
const padRadius = (surface: Site['surface']) => surface === 'roof' ? 6.7 : 7.8

// A clearing is the terrain itself. Only the four laid-out corner strips
// raise a boot. There is no circular deck or rim under a grass landing.
export function padInset({ surface, corners }: Site, dx: number, dy: number) {
  if (surface === 'grass' || surface === 'gravel') {
    if (!corners) return -1
    return Math.min(0.8 - Math.abs(Math.abs(dx) - 6), 0.28 - Math.abs(Math.abs(dy) - 5))
  }
  return padRadius(surface) - Math.hypot(dx, dy)
}

export function landingPad(m: Mesh, { x, y, z, surface, corners }: Site, paintLift = 0) {
  if (surface === 'grass' || surface === 'gravel') {
    if (!corners) return
    m.material = 0
    for (const s of [-1, 1])
      for (const t of [-1, 1]) m.sheet(x + s * 6 - 0.8, y + t * 5 - 0.28, z + padPaint, 1.6, 0.56, 0xfff0c8)
    return
  }
  const radius = padRadius(surface)
  m.material = 9
  // One plane with shared edges, including the painted circle. Stacking
  // solid discs here hid the soles and the skids under the paint.
  const deck = z + padDeck, paint = z + padPaint + paintLift
  const centre: Point = [x, y, deck]
  for (let i = 0; i < 48; i++) {
    const edge = (j: number, r: number): Point => [
      x + r * Math.cos((tau * j) / 48), y + r * Math.sin((tau * j) / 48), deck,
    ]
    const a = edge(i, 5.12), b = edge(i + 1, 5.12)
    const c = edge(i, 5.45), d = edge(i + 1, 5.45)
    const e = edge(i, 6.7), f = edge(i + 1, 6.7)
    m.vertex(centre, 0x495556)
    m.vertex(a, 0x495556)
    m.vertex(b, 0x495556)
    m.quad(a, c, d, b, 0xffcd65)
    m.quad(c, e, f, d, 0x485453)
    if (surface !== 'roof') m.quad(e, edge(i, radius), edge(i + 1, radius), f, 0x9c9478)
  }
  for (const s of [-1, 1]) {
    m.sheet(x + s * 1.35 - 0.36, y - 2.18, paint, 0.72, 4.36, 0xfff7da)
    m.material = 41
    for (const t of [-1, 1]) m.sheet(x + s * 4.65 - 0.34, y + t * 4.65 - 0.34, paint, 0.68, 0.68, 0xffbf49)
    m.material = 9
  }
  m.sheet(x - 0.99, y - 0.37, paint, 1.98, 0.74, 0xfff7da)
}

const cream = 0xfff0c9,
  black = 0x293239
export function fuselage(ship = utilityShip) {
  if (!ship.rearSeats) return finch(Mesh)
  const { tail } = ship
  const orange = ship.paint
  const m = new Mesh()
  m.material = 5
  const sections = [
    [-6.7, 0.12, 0.16, 0.6],
    [-4, 0.3, 0.285, 0.44],
    [-2.67, 0.438, 0.396, 0.324],
    [-2.12, 0.86, 0.81, 0.069],
  ]
  function boomSection(i: number, j: number): Point {
    const [x, w, h, z] = sections[i],
      a = (j * tau) / 12
    const shape = (x: number) => Math.sign(x) * Math.abs(x) ** 0.7
    return [x, w * shape(Math.cos(a)), z + h * shape(Math.sin(a))]
  }
  for (let i = 0; i < sections.length - 1; i++)
    for (let j = 0; j < 12; j++) {
      const paint = i < 2 ? (j === 0 || j === 5 ? cream : orange) : j >= 1 && j <= 4 ? orange : cream
      m.quad(boomSection(i, j), boomSection(i + 1, j), boomSection(i + 1, j + 1), boomSection(i, j + 1), paint)
    }
  // Close the aft end of the boom between the two swept fins.
  for (let j = 2; j < 12; j++)
    for (const k of [0, j, j - 1]) m.vertex(boomSection(0, k), orange)
  // Taper the fins toward their tips. The cream band wraps around
  // both bevelled edges and shares its seams with the orange panels.
  panels(
    m,
    [
      [-6.59, -5.75, 0.105, 0.48, 0.038],
      [-6.738, -6.186, 0.087, 1.67, 0.032],
      [-6.758, -6.245, 0.084, 1.83, 0.031],
      [-6.79, -6.34, 0.08, 2.09, 0.03],
    ],
    [orange, cream, orange],
  )
  panels(
    m,
    [
      [-6.69, -6.4, 0.065, -0.31, 0.025],
      [-6.58, -6.06, 0.095, 0.5, 0.035],
    ],
    [orange],
  )
  stabiliser(m, orange)
  for (const [a, b, r] of utilitySkids) m.tube(a, b, r, black)
  for (const s of [-1, 1]) turbine(m, s)
  // A rolled cowling narrows around the transmission and the air intake.
  panels(
    m,
    [
      [-1.846, 0.526, 0.577, 0.753, 0.102],
      [-1.76, 0.51, 0.579, 1.087, 0.112],
      [-1.633, 0.367, 0.497, 1.232, 0.129],
      [-1.588, 0.302, 0.38, 1.26, 0.073],
    ],
    [orange],
  )
  m.quad([0.517, -0.335, 1.09], [0.517, 0.335, 1.09], [0.391, 0.297, 1.22], [0.391, -0.297, 1.22], black)
  m.cone(0, 0, 1.24, 0.24, 0.24, 0.08, black)
  m.cone(0, 0, 1.32, 0.095, 0.095, 0.33, 0x9aa0a0)
  m.cone(0, 0, 1.59, 0.32, 0.32, 0.13, black)
  m.cone(0, 0, 1.72, 0.18, 0.13, 0.06, 0x9a9b92)
  m.tube([tail, -0.14, 0.62], [tail, 0.32, 0.62], 0.117, black)
  return aircraftCabin(Mesh, m, (j) => boomSection(3, j))
}
function rotorBlade(blur: number) {
  const m = new Mesh()
  // The blade flares out of the grip and sweeps back at the tip. As it
  // spins up, straighten the span and transfer its width into the sweep.
  const tip = rotorRadius - 0.36
  const slow = 1 - blur
  const flex = Math.max(0, 1 - blur * 1.5)
  m.material = bladeFinish + 0.56 * slow
  shell(
    m,
    [
      [0.64, 0.085, 0],
      [1.02, 0.18, 0],
      [3.4, 0.17, 0],
      [tip - 0.14, 0.155, 0],
      [tip, 0.155, 0],
      [rotorRadius, 0.12, -0.105],
    ].map(([x, width, sweep]): Point[] => {
      const w = 0.04 + (width - 0.04) * slow
      const y = sweep * slow
      const z = -0.23 * flex * ((x - 0.64) / (rotorRadius - 0.64)) ** 2
      const h = 0.017 - 0.005 * x / rotorRadius
      return [
        [x, y - w, z - 0.004], [x, y + w * 0.4, z - h], [x, y + w, z - h * 0.52],
        [x, y + w, z + h * 0.52], [x, y + w * 0.4, z + h], [x, y - w, z + 0.004],
      ]
    }),
    (band) => band === 4 ? cream : band === 3 ? utilityShip.paint : black,
  )
  const trail = new Mesh()
  if (!blur) return { blade: m, trail }
  // Keep a narrow blade at the actual rotor radius. Fade the motion
  // blur away from both edges, with a longer sweep behind the blade.
  const sweep = [
    [0.105, 0], [0.034, 0.14], [0, 0.44], [-0.044, 0.29], [-0.105, 0.16],
    [-0.2, 0.125], [-0.31, 0.11], [-0.45, 0.09], [-0.63, 0.06], [-0.81, 0.03], [-1, 0],
  ]
  function strip(inner: number, outer: number, color: number) {
    function edge(r: number, i: number, offset: number) {
      const [angle, opacity] = sweep[i]
      const paint = color === black && angle <= -0.2 ? 0x596369 : color
      // Material 7 carries interpolated opacity in its fractional part.
      trail.write(r * Math.cos(angle), r * Math.sin(angle) + offset, 0, paint, 7 + opacity * blur)
    }
    for (let i = 1; i < sweep.length; i++) {
      const offset = sweep[i][0] >= 0 ? 0.04 : -0.04
      edge(inner, i - 1, offset)
      edge(outer, i - 1, offset)
      edge(outer, i, offset)
      edge(inner, i - 1, offset)
      edge(outer, i, offset)
      edge(inner, i, offset)
    }
  }
  strip(0.4, tip, black)
  strip(tip, rotorRadius, cream)
  return { blade: m, trail }
}
// Reuse the same blades at steady idle and flight speed. Only bake
// intermediate meshes during spin-up and coast-down.
const bladeFrames: ReturnType<typeof rotorBlade>[] = []
type Airframe = ReturnType<typeof fuselage>
let schoolCabin: Airframe | undefined
const cabins: Record<string, Airframe> = {}
export function airframe(f: Flight) {
  if (!f.aircraft.rearSeats) return schoolCabin ??= fuselage(trainer)
  const fresh = restored(f.day, 'helicopter')
  const key = fresh ? 'fresh' : 'tired'
  if (cabins[key]) return cabins[key]
  const ship = fuselage(utilityShip)
  if (!fresh) {
    const worn = tiredShip(utilityShip.paint, cream)
    const donor = donorDoor(worn, utilityShip.paint)
    weather(ship.body, worn)
    weather(ship.distant, worn)
    for (const { face, motion, panel } of ship.leaves) weather(panel, face === 'right' && motion === 'hinge' ? donor : worn)
    // Closed doors are the same painted doors, so nothing changes as one opens.
    ship.shut = new Mesh()
    drawDoors(ship.shut, ship, 0)
    drawDoors(ship.shut, ship.glazing, 0)
  }
  return cabins[key] = ship
}
// Crew and vehicle models both depend on Mesh. Bake the fleet once at
// scene construction, after all model modules have finished loading.
let livestock: ReturnType<typeof cattleModels> | undefined
let mobile: ReturnType<typeof fleetModels> | undefined
let marker: Mesh | undefined
const decks: Partial<Record<ReturnType<typeof crossingState>, Float32Array>> = {}
function fleetMeshes() {
  return (mobile ??= fleetModels(Mesh))
}

function finishWithoutAircraft(m: LiveMesh, cue?: Float32Array) {
  m.aircraftStart = m.aircraftShell = m.shadowLength = m.solidLength = m.length
  if (cue) m.appendWorld(cue)
}

export function beginActors(m: LiveMesh, v: View | undefined, pixelRatio: number) {
  m.length = 0
  m.parts.length = 0
  m.headlamp = undefined
  m.storeyStart = m.storeyEnd = m.upperStoreyEnd = 0
  m.rotorStart = m.truckStart = m.truckEnd = 0
  m.subjectStart = m.subjectEnd = 0
  m.pilotStart = m.bodyStart = m.torsoEnd = m.pilotEnd = 0
  m.pixelsPerMetre = v ? v.zoom * pixelRatio : Infinity
}

export function helicopter(f: Flight, wind = 0, v?: View, stream = new LiveMesh(), pixelRatio = 1, night = false, roomsOnly = false, cue?: Float32Array) {
  const m = stream
  beginActors(m, v, pixelRatio)
  if (f.mine.inside) {
    m.transform = p => p
    if (f.pilot.travel.lifeline) drawLifeline(m, f.pilot.travel.lifeline)
    // The view through the mouth omits the pilot above the rim. The
    // deployed line already hangs in the gallery, even during cabin exit.
    drawShaftLine(m, f)
    activity(m, f, wind, v)
    m.pilotStart = m.bodyStart = m.pilotEnd = m.length
    drawCabin(m, airframe(f), f, v?.zoom ?? Infinity, 'room')
    finishWithoutAircraft(m, cue)
    return m.buffer.subarray(0, m.length)
  }
  if (roomsOnly) {
    f.rooms?.draw(m, f, v, true)
    m.transform = (p) => p
    m.pilotStart = m.bodyStart = m.pilotEnd = m.aircraftStart = m.length
    drawCabin(m, airframe(f), f, v?.zoom ?? Infinity, 'room')
    finishWithoutAircraft(m, cue)
    return m.buffer.subarray(0, m.length)
  }
  if (f.pilot.travel.lifeline) drawLifeline(m, f.pilot.travel.lifeline)
  if (!f.region) {
    activity(m, f, wind, v)
    summerTimber(m, f, v, Mesh)
    if (!v || inFrame(v, footbridge.x, footbridge.y, 2.5, 5)) {
      const state = crossingState(f.day?.morning)
      m.appendWorld(decks[state] ??= centreDeck(new Mesh(), state))
    }
    if (v) {
      movement(m, f, v, fleetMeshes(), night)
      drawWireMarkers(m, v, marker ??= wireMarker(new Mesh()), f.day)
    }
  } else if (f.training) {
    activity(m, f, wind, v)
  } else if (v) {
    drawCattle(m, f, v, (livestock ??= cattleModels(Mesh)))
  }
  if (v && f.region?.parked) {
    const density = m.pixelsPerMetre
    for (const site of f.region.parked) {
      const { x, y, z, paint, glass } = site
      if (!inFrame(v, x, y, z, 7)) continue
      m.pixelsPerMetre = density * localScale(v, x, y, z)
      const start = m.length
      if (glass) {
        m.transform = glass.transform
        m.stamp(glass)
      }
      if (m.pixelsPerMetre < .7) {
        m.transform = ([a, b, c]) => [x + a, y + b, z + c]
        distantPaint(m, paint)
      }
      m.part(start, site, m.length)
    }
    m.pixelsPerMetre = density
    m.transform = p => p
  }
  if (v) f.rooms?.draw(m, f, v)
  const load = f.cargo ?? f.stagedCargo
  if (load) drawGenerator(m, f, load)
  debris(m, f)
  if (v && f.hose.place === 'pump' && !f.hose.transfer) {
    if (inFrame(v, pump.x, pump.y, 1, 2)) drawHose(m, f, undefined, pump)
    if (f.parking.upgrades.helipad && inFrame(v, cabinPump.x, cabinPump.y, pumpHeight(cabinPump) + 1, 2))
      drawHose(m, f, undefined, cabinPump)
  }
  m.aircraftStart = m.length
  const body = basis(f.yaw, f.pitch, f.roll)
  const place = ([a, b, c]: Point): Point => [f.x + a, f.y + b, f.z + 1.45 + c]
  const local = (p: Point) => place(body(...p))
  m.transform = local
  m.material = 5
  // A landed helicopter can be kilometres behind a walker or driver.
  // Allow for the whole rotor disc, tail and their long evening shadows.
  const offscreen = v?.survey || v && f.grounded && !f.crash && (f.pilot.mode === 'walking' || f.pilot.mode === 'driving') &&
    !inFrame(v, f.x, f.y, f.z + 1.45, 18) && f.riders.every(r => r.truck || r.mode === 'riding')
  drawCabin(m, airframe(f), f, v?.zoom ?? Infinity, offscreen ? 'offscreen' : 'full')
  if (offscreen) {
    finishWithoutAircraft(m, cue)
    if (!f.region) drawWires(m, v, night)
    atmosphere(m, f, v, wind)
    return m.buffer.subarray(0, m.length)
  }
  const powered = f.engine.stage !== 'off' && (!night || (f.engine.stage !== 'stopping' && f.engine.stage !== 'flameout'))
  const service = f.day?.shift?.service
  if (service?.stage === 'fitting' && f.kit.delivered) servicePanel(m, f.time - service.since!)
  const flashing = powered && Math.sin(f.time * 6) > 0.5
  if (searchLamp(f)) {
    m.material = 28
    m.tube([1.76,0,-.91], [1.771,0,-.938], .103, 0xffffdc, 8)
    m.material = 5
  }
  const { tail, blades: count, rotor, beacon, rearSeats } = f.aircraft
  if (night && powered) {
    // The small trainer has no pair of end fins. It carries the
    // position lights high on the shoulders, behind the canopy.
    const width = Math.min(.35, Math.max(.113, 1.32 / m.pixelsPerMetre))
    const x = rearSeats ? -5.64 : -.139, y = rearSeats ? 1.13 : .96, z = rearSeats ? .659 : .571
    m.material = 28
    for (const side of [-1, 1])
      m.box(x - width / 2, y * side - width / 2, z, width, width, width * .75, side < 0 ? 0xff5935 : 0x65ffc2)
    if (flashing) m.box(tail - .22 - width * .6, -width * .6, beacon, width * 1.2, width * 1.2, width, 0xff7050)
    m.material = 5
  }
  if (!night || !flashing) m.box(tail - 0.31, -0.07, beacon, 0.18, 0.14, 0.082, flashing ? 0xfffbf0 : 0x951909)
  // A rotor passing overhead should neither trigger nor inherit a cabin fade.
  if (f.pilot.mode !== 'seated') m.part(m.aircraftShell, f, m.length)
  // A depth map freezes spinning blades into solid bars across the
  // cabin. Only the fixed mast and hub cast a shadow at flight RPM.
  m.rotorStart = m.shadowLength = m.length
  const hub = local([0, 0, 1.65])
  const disc = basis(f.yaw, f.discPitch, f.discRoll)
  const speed = Math.min(1, Math.max(0, (f.rpm - 0.1) / 0.78))
  const frame = Math.round(32 * speed * (2 - speed))
  const blur = frame / 32
  const { blade, trail } = (bladeFrames[frame] ??= rotorBlade(blur))
  const sweeps: Mesh['transform'][] = []
  const scale = rotor / rotorRadius
  for (let i = 0; i < count; i++) {
    const angle = f.phase + (i * tau) / count,
      c = Math.cos(angle),
      s = Math.sin(angle)
    m.transform = ([x, y, z]) => {
      const [a, b, d] = disc(scale * (x * c - y * s), scale * (x * s + y * c), z)
      return [hub[0] + a, hub[1] + b, hub[2] + d]
    }
    m.material = 5
    m.box(0.16, -0.105, -0.054, 0.57, 0.21, 0.108, 0x676b6c)
    if (f.crash) {
      m.box(0.72, -0.11, 0, 0.58 + i * 0.21, 0.22, 0.056, black)
      continue
    }
    m.cone(0.57, 0, 0.054, 0.078, 0.078, 0.036, 0xb6b7ae, 6)
    m.stamp(blade)
    if (blur) sweeps.push(m.transform)
    const u = Math.cos(angle + f.phase * 2.1),
      v = Math.sin(angle + f.phase * 2.1)
    m.transform = ([x, y, z]) => local([tail + x * u - y * v, 0.24 + z + y * 0.28, 0.62 + x * v + y * u])
    m.material = bladeFinish + 0.56 * (1 - blur)
    // Give the blade an edge in the rear view. Butt the tip up against
    // the dark section so the two colours never compete for depth.
    if (count === 2) {
      for (let j = 0; j < 6; j++)
        m.box(0.075 + j * 0.105, -0.057, -0.014, 0.105, 0.114, 0.028, j % 2 ? 0xfffdf6 : 0x1a2023)
    } else {
      m.box(0.075, -0.08, -0.014, 0.615, 0.16, 0.028, black)
      m.box(0.69, -0.08, -0.014, 0.17, 0.16, 0.028, cream)
    }
  }
  m.solidLength = m.length
  if (f.crash || f.rpm < 0.08) m.shadowLength = m.length
  if (v && !f.region) drawWires(m, v, night)
  // Depth-test goals against the scene, without casting a shadow or
  // writing depth into the rotor, particle or visibility passes.
  if (cue) m.appendWorld(cue)
  // Only real blades write depth. Even the nearly invisible end of a
  // motion trail used to hide the pilot from the visibility query.
  for (const transform of sweeps) {
    m.transform = transform
    m.stamp(trail)
  }
  if (v) atmosphere(m, f, v, wind)
  return m.buffer.subarray(0, m.length)
}

// A few shared silhouettes serve the whole forest. Positions, heights and
// contact tests come from the same tree list.
export function treeMesh(kind: number) {
  const m = new Mesh(), master = treeModel(kind)
  for (let i = 0; i < master.length; i += treeStride)
    m.write(master[i], master[i + 1], master[i + 2], master[i + 3], master[i + 4])
  return m
}
