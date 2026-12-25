import test from 'node:test'
import assert from 'node:assert/strict'
import { initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { airport } from '../src/games/chopperValley/airport.ts'
import { schoolLots } from '../src/games/chopperValley/airfield.ts'
import { rescueBay, towerCab } from '../src/games/chopperValley/schoolBuildings.ts'
import { circuitFor, lots as riverside, cottageRooms, lakeBuildings } from '../src/games/chopperValley/lakeBuildings.ts'
import { local, worldPoint, worldVector } from '../src/games/chopperValley/buildings/axes.ts'
import { walkAt } from '../src/games/chopperValley/buildings/walking.ts'
import { helicopter, LiveMesh } from '../src/games/chopperValley/geometry.ts'
import { foreground, staticParts } from '../src/games/chopperValley/foreground.ts'
import { objectFades } from '../src/games/chopperValley/visibility.ts'
import { drawLeaves } from '../src/games/chopperValley/buildings/entrances.ts'
import { indoorLight, lightScale } from '../src/games/chopperValley/buildings/windowLights.ts'
import { moonBuildings } from '../src/games/chopperValley/moonlight.ts'
import { framing } from '../src/games/chopperValley/view.ts'
import { tileStream } from '../src/games/chopperValley/tileStream.ts'

const regions = [
  [undefined, riverside],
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
      const roller = d.y > 0 && d.x === floor.shutter?.x
      const start = roller ? 3.1 : 1.27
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
          const site = f.rooms.openings.get(lot)
          const opening = site?.leaves.get(index) ?? 0
          const amount = Math.abs(opening)
          if (amount) assert.equal(Math.sign(opening), roller ? 1 : -1, label + ' holds its direction across the sill')
          if (distance() > 0 && distance() < .15 && amount > .8) {
            const cover = site.entrance.canopies[side > 0 ? 'front' : 'rear']
            assert.equal(f.rooms.canopy?.part, cover, label)
          }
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

test('front and rear leaves swing away from the pilot and reset after closing', () => {
  const mesh = new LiveMesh()
  for (const lot of riverside.filter(l => l.id === 'bakery' || l.id === 'powerhouse')) {
    const { floor } = walkAt(lot)(0)
    for (const [index, d] of floor.doors.entries()) {
      if (!d.outside || (d.y > 0 && d.x === floor.shutter?.x)) continue
      const f = initialFlight()
      f.rooms = cottageRooms()
      const place = offset => {
        Object.assign(f.pilot, worldPoint(lot, d.x, d.y + offset), { mode: 'walking', focus: 1, z: lot.z + .075 })
        stand(f.pilot)
        f.rooms.update(f, 0)
      }
      for (const side of [Math.sign(d.y), -Math.sign(d.y)]) {
        place(side * .55)
        const approach = worldVector(lot, 0, -side)
        f.pilot.vx = approach.x
        f.pilot.vy = approach.y
        for (const dt of [.11, .15]) {
          f.rooms.update(f, dt)
          const site = f.rooms.openings.get(lot)
          for (const leaf of site.entrance.leaves.filter(l => l.index === index)) {
            mesh.length = 0
            drawLeaves(mesh, { leaves: [leaf] }, site.leaves, false, lot.z + .075)
            const hinge = local(lot, leaf.x, leaf.y)
            let reach = 0
            for (let i = 0; i < mesh.length; i += 5) {
              const q = local(lot, mesh.buffer[i], mesh.buffer[i+1])
              const away = (hinge.y - q.y) * side
              assert.ok(away > -.16, 'only the hardware can project past the hinge')
              reach = Math.max(reach, away)
            }
            assert.ok(reach > .55)
          }
        }
        place(-side * 2)
        f.rooms.update(f, 2.5)
        assert.ok(!f.rooms.openings.has(lot))
      }
    }
  }
})

test('a resident coming out keeps the swing clear of a pilot waiting outside', () => {
  const lot = riverside.find(l => l.id === 'powerhouse')
  const { doors } = walkAt(lot)(0).floor
  const index = doors.findIndex(d => d.outside && d.y > 0 && d.x === 0)
  const d = doors[index]
  for (const waiting of [false, true]) {
    const f = initialFlight()
    f.rooms = cottageRooms()
    Object.assign(f.pilot, worldPoint(lot, d.x, d.y + (waiting ? .55 : 3)), { mode: 'walking', focus: 1, z: lot.z })
    f.staff = [{ ...worldPoint(lot, d.x, d.y - .65), z: lot.z + .075, vx: 0, vy: 1, trip: { door: lot } }]
    f.rooms.update(f, .3)
    assert.equal(f.rooms.openings.get(lot).leaves.get(index), waiting ? -1 : 1)
  }
})

test('tilting past an open shop door eases just the awning over that entrance', () => {
  for (const lot of riverside.filter(l => l.id === 'bakery' || l.id === 'hotel')) {
    const f = initialFlight(), p = f.pilot
    f.rooms = cottageRooms()
    const d = walkAt(lot)(0).floor.doors.find(d => d.outside && d.y > 0)
    const dir = worldVector(lot, 0, 1)
    Object.assign(p, worldPoint(lot, d.x, d.y + .9), { mode: 'walking', focus: 1, z: lot.z })
    stand(p)
    p.vx = -dir.x
    p.vy = -dir.y
    f.rooms.update(f, .5)
    const { key } = f.rooms.openings.get(lot).entrance.canopies.front
    const stream = { torsoEnd: 1, chest: [p.x, p.y, p.z + 1.1], head: [p.x, p.y, p.z + 1.7] }
    const blockers = foreground(), fades = objectFades()
    function frame(tilt) {
      f.time += 1 / 60
      const v = framing(f, 0, 960, 576, false, false, Math.atan2(dir.x, dir.y), tilt)
      blockers.begin(f, v, stream, 'walking', false)
      fades.begin(f.time, f.time)
      fades.update(blockers.covered, blockers.near)
      for (const active of fades.active.keys()) assert.equal(active, key)
      return fades.opacity.get(key) ?? 1
    }
    let prior = frame(-.45)
    assert.equal(prior, 1)
    for (let i = 1; i <= 180; i++) {
      const opacity = frame(-.45 + Math.min(i, 180 - i) / 120)
      assert.ok(Math.abs(opacity - prior) < .1, [lot.id, i, prior, opacity].join(' '))
      if (i === 90) assert.ok(opacity < .21)
      prior = opacity
    }
    assert.equal(prior, 1)
  }
})

test('the first frame out of a hangar counts the opposite door and the wall together', () => {
  const lot = schoolLots.find(l => l.id === 'hangar')
  const f = initialFlight(airport), p = f.pilot
  const d = walkAt(lot)(0).floor.doors.find(d => d.outside && d.y < 0)
  const dir = worldVector(lot, 0, -1)
  function move(outside, dt) {
    Object.assign(p, worldPoint(lot, d.x, d.y - outside), {
      mode: 'walking', focus: 1, z: lot.z, yaw: Math.atan2(-dir.y, -dir.x),
    })
    stand(p)
    p.vx = dir.x
    p.vy = dir.y
    f.rooms.update(f, dt)
  }
  move(.1, .28)
  // Back through in the wide view. The close eye stays on this side
  // of the hangar and can't see through the opposite wall.
  const rotation = Math.atan2(dir.x, dir.y)
  const through = framing(f, 0, 960, 576, true, false, rotation + Math.PI + Math.PI / 36, -.43)
  const clear = framing(f, 0, 960, 576, true, false, rotation, -.43)
  const m = new LiveMesh()
  const behind = foreground(), street = foreground()
  move(-.62, .25)
  assert.equal(f.rooms.interior, 1)
  behind.begin(f, through, m, '', false)
  street.begin(f, clear, m, '', false)
  move(-.47, .05)
  const exterior = staticParts(f.rooms.openings.get(lot).entrance.mesh)
  for (const [blockers, view] of [[behind, through], [street, clear]]) {
    const live = helicopter(f, 0, view, m)
    assert.ok(blockers.begin(f, view, m, 'walking', false))
    blockers.scan(exterior, 0)
    for (const part of m.parts) blockers.moving(part, live)
    blockers.finish()
  }
  assert.equal(behind.near.get(lot), 1)
  assert.equal(street.covered.has(lot), false)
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

// No gaps or anonymous boxes between the roof, signs and overhangs.
// Doors can change the batch layout, but each cover keeps its geometry
// and its own fade across that swap, even on a tile shared by neighbours.
function checkFacade(lot, house, tile, name, seen) {
  function parts(mesh, first, end) {
    const ranges = staticParts(mesh).filter(p => p.first >= first && p.end <= end)
    for (const part of ranges) {
      assert.equal(part.first, first, name)
      assert.equal(part.facade ?? part.key, lot, name)
      first = part.end
    }
    assert.equal(first, end, name)
    return ranges
  }
  const closed = parts(tile, ...tile.facades.get(lot))
  const open = parts(house.mesh, 0, house.mesh.data.length / 5)
  const covers = Object.values(house.canopies)
  assert.equal(open.length, 1 + covers.length, name)
  assert.equal(new Set(closed.map(p => p.key)).size, open.length, name)
  for (const cover of covers) {
    assert.ok(!seen.has(cover.key), name)
    seen.add(cover.key)
    assert.ok(open.some(p => p.key === cover.key && p.facade === lot), name)
    const original = closed.filter(p => p.key === cover.key).flatMap(p => tile.data.slice(p.first * 5, p.end * 5))
    assert.deepEqual(house.mesh.data.slice(cover.first * 5, cover.end * 5), original, name)
  }
}

test('every entrance keeps its facade fades and original panels and reveals the room when fully open', () => {
  const m = new LiveMesh()
  const seen = new Set()
  for (const [region, sites] of regions) {
    const source = region ?? moonBuildings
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
      checkFacade(lot, house, facade, name, seen)
      for (const [i, d] of floor.doors.entries()) {
        if (!d.outside) continue
        const leaves = house.leaves.filter(leaf => leaf.index === i)
        const roller = d.y > 0 && d.x === floor.shutter?.x
        assert.equal(leaves.length, d.width > 1.5 && !roller ? 2 : 1, name)
        m.length = 0
        drawLeaves(m, house, new Map([[i, 1]]), false, lot.z + .075)
        for (const offset of [-.28, 0, .28]) {
          const hit = throughDoor(lot, d, offset, house.mesh.data, m.buffer.subarray(0, m.length))
          assert.equal(hit, 8 + indoorLight + (region ? 0 : circuitFor(lot) / lightScale), name + ' door ' + i + ' across ' + offset)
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
    bindBuffer() {}, bufferData() {}, bufferSubData() {},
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

test('holding Look keeps the entire building together with independent lights on each floor', () => {
  for (const [region, sites] of regions) {
    const f = initialFlight(region)
    f.rooms ??= cottageRooms()
    for (const lot of sites) {
      const floor = walkAt(lot)(0).floor
      Object.assign(f.pilot, worldPoint(lot, floor.entry.x, floor.entry.y - 1.42),
        { z: lot.z + .075, mode: 'walking', focus: 1 })
      stand(f.pilot)
      f.rooms.resume(f, 0)
      const cut = f.rooms.showing
      assert.ok(cut?.lot === lot, lot.id)
      const full = cut.inspect()
      assert.ok(full === cut.inspect() && full.mesh !== cut.mesh, lot.id)
      const { lights } = full
      let at = 0
      for (let level = 0; level < floor.floors; level++) {
        const storey = walkAt(lot)(level).floor
        const end = lights[at * 4]
        assert.ok(end > at && end <= lights.length / 4, lot.id)
        const base = lot.z + .075 + storey.z
        while (++at < end) {
          const z = lights[at * 4 + 2]
          assert.ok(z > base && z < base + storey.height, lot.id + ' ' + level)
        }
      }
      assert.equal(at * 4, lights.length, lot.id)
    }
  }
})

test('a building door opens automatically before the pilot reaches the sill, even with a parcel', () => {
  const lot = riverside.find(l => l.envelope?.use === 'pilot')
  const d = walkAt(lot)(0).floor.doors.find(d => d.outside && d.y > 0)
  for (const loaded of [true, false]) {
    const f = initialFlight(), p = f.pilot
    f.rooms = cottageRooms()
    Object.assign(p, worldPoint(lot, d.x, d.y + 3), { mode: 'walking', focus: 1, z: lot.z, yaw: Math.PI / 2 })
    stand(p)
    if (loaded) f.kit.place = 'hands'
    const walk = worldVector(lot, 0, -1)
    for (let i = 0; i < 180 && local(lot, p.x, p.y).y > d.y; i++) step(f, { ...neutral(), walk })
    assert.ok(local(lot, p.x, p.y).y <= d.y)
    assert.ok(f.rooms.open)
    for (let i = 0; i < 65; i++) step(f, { ...neutral(), walk })
    assert.equal(f.rooms.showing?.lot, lot)
    if (loaded) assert.equal(f.kit.place, 'hands')
    for (let i = 0; i < 120; i++) step(f, neutral())
    assert.equal(f.rooms.open, false)
  }
})
