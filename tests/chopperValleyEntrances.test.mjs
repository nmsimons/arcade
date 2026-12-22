import test from 'node:test'
import assert from 'node:assert/strict'
import { initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { airport } from '../src/games/chopperValley/airport.ts'
import { schoolLots } from '../src/games/chopperValley/airfield.ts'
import { rescueBay, towerCab } from '../src/games/chopperValley/schoolBuildings.ts'
import { lots as riverside, cottageRooms, lakeBuildings } from '../src/games/chopperValley/lakeBuildings.ts'
import { lots } from '../src/games/chopperValley/wattle/plan.ts'
import { survey, tileSize } from '../src/games/chopperValley/wattle/survey.ts'
import { rooms } from '../src/games/chopperValley/wattle/rooms.ts'
import { local, worldPoint, worldVector } from '../src/games/chopperValley/buildings/axes.ts'
import { walkAt } from '../src/games/chopperValley/buildings/walking.ts'
import { LiveMesh } from '../src/games/chopperValley/geometry.ts'
import { drawLeaves } from '../src/games/chopperValley/buildings/entrances.ts'
import { indoorLight } from '../src/games/chopperValley/buildings/windowLights.ts'
import { moonBuildings } from '../src/games/chopperValley/moonlight.ts'
import { tile } from '../src/games/chopperValley/wattle/scenery.ts'
import { framing } from '../src/games/chopperValley/view.ts'
import { tileStream } from '../src/games/chopperValley/tileStream.ts'

const wattle = { ...survey, rooms }
const regions = [
  [undefined, riverside],
  [wattle, lots],
  [airport, [...schoolLots, towerCab, rescueBay]],
]

test('every exterior door shows a clear opening on approach and again after stepping back outside', () => {
  for (const [region, sites] of regions) for (const lot of sites) {
    const floor = walkAt(lot)(0).floor
    for (const [index, d] of floor.doors.entries()) {
      if (!d.outside) continue
      const label = [lot.id, lot.x, lot.y, d.x, d.y].join(' ')
      const f = initialFlight(region), p = f.pilot
      f.rooms ??= cottageRooms()
      const side = Math.sign(d.y)
      const dir = worldVector(lot, 0, side)
      const start = d.y > 0 && d.x === floor.shutter?.x ? 3.1 : 1.27
      Object.assign(p, worldPoint(lot, d.x, d.y + side * start), {
        mode: 'walking', focus: 1, z: lot.z, yaw: Math.atan2(-dir.y, -dir.x),
      })
      stand(p)
      const distance = () => side * (local(lot, p.x, p.y).y - d.y)
      function tick(speed) {
        step(f, { ...neutral(), walk: { x: speed * dir.x, y: speed * dir.y } })
      }
      function cross(direction, limit) {
        let visible = false
        for (let i = 0; direction * distance() < limit && i < 140; i++) {
          tick(.35 * direction)
          const amount = f.rooms.openings.get(lot)?.leaves.get(index) ?? 0
          // Shutters can still be rolling up well above the pilot's head.
          if (distance() > 0 && !f.rooms.showing && amount > .8) visible = true
        }
        assert.ok(visible, label + (direction > 0 ? ' on exit' : ' on approach'))
      }
      cross(-1, .66)
      assert.equal(f.rooms.showing?.lot, lot, label)
      for (let i = 0; i < 38; i++) tick(0)
      cross(1, 1.35)
      assert.equal(f.rooms.showing, undefined, label)
      assert.ok(distance() > .65, label)
    }
  }
})

// Look slightly down from the street. Project onto the door plane
// and use barycentric weights to find the first surface along the ray.
function throughDoor(lot, door, offset, ...meshes) {
  function point(data, i) {
    const { x, y } = local(lot, data[i], data[i + 1])
    const depth = (door.y - y) * Math.sign(door.y)
    return { x: x - door.x - offset, y: data[i + 2] - lot.z + depth * .335 - 1.13, depth }
  }
  let nearest = Infinity, material
  for (const data of meshes) for (let i = 0; i < data.length; i += 15) {
    const a = point(data, i), b = point(data, i + 5), c = point(data, i + 10)
    const u = b.x * c.y - c.x * b.y, v = c.x * a.y - a.x * c.y, w = a.x * b.y - b.x * a.y
    if (Math.min(u, v, w) < -1e-8 && Math.max(u, v, w) > 1e-8) continue
    const total = u + v + w
    if (Math.abs(total) < 1e-9) continue
    const depth = (a.depth * u + b.depth * v + c.depth * w) / total
    if (depth > -1.5 && depth < nearest) {
      nearest = depth
      material = data[i + 4]
    }
  }
  return material
}

test('every entrance keeps its original panels and reveals the room when fully open', () => {
  const m = new LiveMesh()
  for (const [region, sites] of regions) {
    const source = region === wattle ? { tile, tileSize } : region ?? moonBuildings
    for (const lot of sites) {
      const f = initialFlight(region)
      f.rooms ??= cottageRooms()
      const floor = walkAt(lot)(0).floor
      const door = floor.doors.find(d => d.outside)
      const side = Math.sign(door.y)
      Object.assign(f.pilot, worldPoint(lot, door.x, door.y + side * .1),
        { mode: 'walking', focus: 1, z: lot.z })
      stand(f.pilot)
      f.rooms.update(f, .1)
      const name = [lot.id, lot.x, lot.y].join(' ')
      const house = f.rooms.openings.get(lot)?.entrance
      assert.ok(house, name)
      const facade = source.tile(Math.floor(lot.x / source.tileSize), Math.floor(lot.y / source.tileSize))
      const [from, end] = facade.facades.get(lot)
      for (const [i, d] of floor.doors.entries()) {
        if (!d.outside) continue
        const leaves = house.leaves.filter(leaf => leaf.index === i)
        const roller = d.y > 0 && d.x === floor.shutter?.x
        assert.equal(leaves.length, d.width > 1.5 && !roller ? 2 : 1, name)
        m.length = 0
        drawLeaves(m, house, new Map([[i, 1]]), false, lot.z + .075)
        for (const offset of [-.28, 0, .28]) {
          const hit = throughDoor(lot, d, offset, house.mesh.data, m.buffer.subarray(0, m.length))
          assert.equal(hit, 8 + indoorLight, name + ' door ' + i + ' across ' + offset)
        }
        for (const leaf of leaves) {
          const part = facade.entrances.find(e => e.from >= from * 5 && e.to <= end * 5 &&
            Math.hypot(e.pivot[0] - leaf.x, e.pivot[1] - leaf.y, e.pivot[2] - leaf.z) < .0001)
          assert.ok(part, name)
          m.length = 0
          drawLeaves(m, { leaves: [leaf] }, new Map(), false, lot.z + .075)
          const original = new Float32Array(facade.data.slice(part.from, part.to))
          assert.deepEqual(m.buffer.subarray(0, m.length), original, name)
        }
      }
    }
  }
})

test('two residents can use neighbouring entrances without closing or rebuilding the other room', () => {
  const cell = lakeBuildings.cells.find(c => c.lots.length > 1)
  const [a, b] = cell.lots
  const buffers = new Set()
  const tiles = tileStream({
    createBuffer() {
      const buffer = {}
      buffers.add(buffer)
      return buffer
    },
    bindBuffer() {}, bufferData() {},
    deleteBuffer(buffer) { assert.ok(buffers.delete(buffer)) },
  }, { ...lakeBuildings, cells: [cell] })
  const f = initialFlight()
  f.rooms = cottageRooms()
  f.x = (a.x + b.x) / 2
  f.y = (a.y + b.y) / 2
  const view = framing(f, 0, 960, 540, false)
  const draw = () => tiles.visible(view, undefined, f.rooms.openings)
  const closed = draw()[0].buffer
  f.staff = [a, b].map((lot, i) => {
    const d = walkAt(lot)(0).floor.doors.find(d => d.outside)
    return { ...f.staff[i], ...worldPoint(lot, d.x, d.y), z: lot.z, vx: 0, vy: 0, trip: { door: lot } }
  })
  f.rooms.update(f, .25)
  assert.equal(f.rooms.openings.size, 2)
  const both = draw()
  assert.equal(buffers.size, 3)
  const occupied = both.find(t => t.parts.some(part => part.key === b)).buffer
  assert.notEqual(occupied, closed)
  f.staff[0].trip = undefined
  f.rooms.update(f, .5)
  assert.equal(f.rooms.openings.size, 1)
  const one = draw()
  assert.equal(buffers.size, 2)
  assert.ok(one.some(t => t.buffer === occupied))
  assert.ok(one.some(t => t.buffer === closed && t.parts.some(part => part.key === a)))
  f.staff[1].trip = undefined
  f.rooms.update(f, .5)
  assert.equal(draw()[0].buffer, closed)
  assert.equal(buffers.size, 1)
  tiles.dispose()
  assert.equal(buffers.size, 0)
})
