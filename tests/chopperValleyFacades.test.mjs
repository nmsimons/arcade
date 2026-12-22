import assert from 'node:assert/strict'
import test from 'node:test'
import { houses } from '../src/games/chopperValley/district.ts'
import { airport } from '../src/games/chopperValley/airport.ts'
import { schoolLots } from '../src/games/chopperValley/airfield.ts'
import { towerCab, rescueBay } from '../src/games/chopperValley/schoolBuildings.ts'
import { lakeBuildings, cottageRooms, lots as blackwood } from '../src/games/chopperValley/lakeBuildings.ts'
import { lots as wattle } from '../src/games/chopperValley/wattle/plan.ts'
import { tile } from '../src/games/chopperValley/wattle/scenery.ts'
import { tileSize, survey } from '../src/games/chopperValley/wattle/survey.ts'
import { buildingIds, buildings } from '../src/games/chopperValley/buildings/inventory.ts'
import { buildingMesh } from '../src/games/chopperValley/buildings/models.ts'
import { rooms } from '../src/games/chopperValley/wattle/rooms.ts'
import { initialFlight } from '../src/games/chopperValley/flight.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { worldPoint } from '../src/games/chopperValley/buildings/axes.ts'
import { walkAt } from '../src/games/chopperValley/buildings/walking.ts'
import { drawLeaves } from '../src/games/chopperValley/buildings/entrances.ts'
import { sill } from '../src/games/chopperValley/buildings/rooms.ts'
import { LiveMesh, Mesh, riversideBuilding } from '../src/games/chopperValley/geometry.ts'

// Barycentric depth at a projected point. Ignore edges when testing for
// overlap, but include them when looking for a surface hiding the joint.
function depth({ a, b, c }, x, y, inset = 0) {
  const u = (b[0] - x) * (c[1] - y) - (b[1] - y) * (c[0] - x)
  const v = (c[0] - x) * (a[1] - y) - (c[1] - y) * (a[0] - x)
  const w = (a[0] - x) * (b[1] - y) - (a[1] - y) * (b[0] - x)
  const area = u + v + w
  if (Math.abs(area) < 1e-9 || Math.min(u / area, v / area, w / area) < inset) return
  return (u * a[2] + v * b[2] + w * c[2]) / area
}

// Inspect the submitted triangles at GPU precision, straight on and
// obliquely. A roof can hide a window ledge from directly above.
function checkPaint(name, data, ground = 0, cutaway = false) {
  const d = Float32Array.from(data)
  for (const axis of [0, 1, 2]) for (const slope of [0, 1, -1]) {
    function project(i) {
      const z = d[i + axis]
      return [d[i + (axis + 1) % 3] + slope * z, d[i + (axis + 2) % 3] + slope * z, z]
    }
    const faces = [], planes = new Map()
    for (let i = 0; i < d.length; i += 15) {
      const a = project(i), b = project(i + 5), c = project(i + 10)
      const face = {
        a, b, c, color: d[i + 3],
        left: Math.min(a[0], b[0], c[0]), right: Math.max(a[0], b[0], c[0]),
        low: Math.min(a[1], b[1], c[1]), high: Math.max(a[1], b[1], c[1]),
      }
      if (face.left === face.right || face.low === face.high) continue
      faces.push(face)
      if (a[2] !== b[2] || b[2] !== c[2] || (axis === 2 && a[2] <= Math.fround(ground))) continue
      if (!planes.has(a[2])) planes.set(a[2], [])
      planes.get(a[2]).push(face)
    }
    for (const [plane, group] of planes) for (const a of group) for (const b of group) {
      if (a.color >= b.color) continue
      const left = Math.max(a.left, b.left), right = Math.min(a.right, b.right)
      const low = Math.max(a.low, b.low), high = Math.min(a.high, b.high)
      if (left >= right || low >= high) continue
      // Probe just inside the edge, away from the panel's diagonal.
      const x = right - (right - left) / 8, y = (low + high) / 2
      if (depth(a, x, y, 1e-6) === undefined || depth(b, x, y, 1e-6) === undefined) continue
      // Cutaways omit undersides and are only viewed from above.
      const rise = axis === 2 ? 1 : -slope
      let front = cutaway && rise < 0, back = cutaway && rise > 0
      for (const f of faces) {
        if (x < f.left || x > f.right || y < f.low || y > f.high) continue
        const z = depth(f, x, y)
        if (z > plane + 1e-6) front = true
        if (z < plane - 1e-6) back = true
        if (front && back) break
      }
      assert.ok(front && back, `${name} at ${'xyz'[axis]}=${plane} overlaps #${a.color.toString(16)} and #${b.color.toString(16)}`)
    }
  }
}

for (const [name, sites, source] of [
  ['Blackwood', blackwood, lakeBuildings],
  ['Wattle', wattle, { ...survey, rooms, tile, tileSize }],
  ['Kestrel Field', [...schoolLots, towerCab, rescueBay], airport],
]) test(`${name} walls and fittings have one visible finish before, during and after entry`, () => {
  const doors = new LiveMesh()
  for (const lot of sites) {
    const mesh = source.tile(Math.floor(lot.x / source.tileSize), Math.floor(lot.y / source.tileSize))
    const [start, end] = mesh.facades.get(lot)
    const label = `${lot.id} at ${lot.x},${lot.y}`
    checkPaint(label, mesh.data.slice(start * 5, end * 5), lot.z)

    // Approaching a door swaps the static facade for a cut opening with
    // its own jambs and moving panels. Check both sides of that swap.
    const f = initialFlight(source === lakeBuildings ? undefined : source)
    f.rooms ??= cottageRooms()
    const plan = walkAt(lot)
    const { floor } = plan(0)
    const door = floor.doors.find(d => d.outside)
    Object.assign(f.pilot, worldPoint(lot, door.x, door.y + Math.sign(door.y) * .1),
      { mode: 'walking', focus: 1, z: lot.z })
    stand(f.pilot)
    f.rooms.update(f, .1)
    const site = f.rooms.openings.get(lot)
    assert.ok(site, label)
    const house = site.entrance
    for (const amount of [0, .5, 1]) {
      doors.length = 0
      const opening = new Map(house.leaves.map(leaf => [leaf.index, amount]))
      drawLeaves(doors, house, opening, false, lot.z + sill)
      const data = house.mesh.data.concat(Array.from(doors.buffer.subarray(0, doors.length)))
      checkPaint(`${label} door ${amount}`, data, lot.z)
    }
    for (let i = 0; i < floor.floors; i++) {
      const base = lot.z + sill + plan(i).floor.z
      checkPaint(`${label} floor ${i}`, site.model(i).data, base, true)
    }
  }
})

test('catalogue roofs, doors and trim have no exposed overlapping paint', () => {
  for (const id of buildingIds) checkPaint(id, buildingMesh(id).data)
})

// Look down the outside edges of both the wall and its 15 cm corner post.
// Meeting a zero-thickness roof at a shared edge can expose wall-colored
// samples even when no two triangles share a plane.
function checkEaves(name, data, width, length, lot) {
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const over of [0, .075]) {
    const u = sx * (width / 2 + over), v = sy * (length / 2 + over)
    const { x, y } = lot ? worldPoint(lot, u, v) : { x: u, y: v }
    let corner = -Infinity, roof = -Infinity
    for (let i = 0; i < data.length; i += 15) {
      const a = data.slice(i, i + 3), b = data.slice(i + 5, i + 8), c = data.slice(i + 10, i + 13)
      for (const [vx, vy, vz] of [a, b, c])
        if (Math.abs(vx - x) < 1e-6 && Math.abs(vy - y) < 1e-6) corner = Math.max(corner, vz)
      const z = depth({ a, b, c }, x, y, -1e-6)
      if (z > roof) roof = z
    }
    assert.ok(Number.isFinite(corner) && roof > corner + .005, `${name} at ${x},${y} corner ${corner}, roof ${roof}`)
  }
}

test('pitched roofs cover the wall corners and the outside edges of the posts', () => {
  for (const id of buildingIds) {
    const b = buildings[id]
    if (b.roof !== 'flat') checkEaves(id, buildingMesh(id).data, b.width, b.depth)
  }
  for (const house of houses) {
    if (house.use === 'sawmill') continue
    const m = new Mesh()
    riversideBuilding(m, house)
    checkEaves(house.use, m.data, house.w, house.d, house.lot)
  }
})
