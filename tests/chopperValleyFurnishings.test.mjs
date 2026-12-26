import test from 'node:test'
import { paneGlass } from '../src/games/chopperValley/finishes.ts'
import assert from 'node:assert/strict'
import { Mesh } from '../src/games/chopperValley/geometry.ts'
import { circuitFor, lots } from '../src/games/chopperValley/lakeBuildings.ts'
import { initialFlight } from '../src/games/chopperValley/flight.ts'
import { startFreeNight } from '../src/games/chopperValley/dailyLife.ts'
import { lightCapacity, lightScale } from '../src/games/chopperValley/buildings/windowLights.ts'
import { surfaceOrigin, surfaceWidth, surfaceHeight } from '../src/games/chopperValley/surface.ts'
import { roomLight, moonBuildings, moonLamps, occupiedFloors } from '../src/games/chopperValley/moonlight.ts'
import { people, routine } from '../src/games/chopperValley/residents.ts'
import { neighbours, mainStreet, riverside } from '../src/games/chopperValley/district.ts'
import { local, localVector, worldPoint } from '../src/games/chopperValley/buildings/axes.ts'
import { buildings, buildingIds } from '../src/games/chopperValley/buildings/inventory.ts'
import { buildingMesh } from '../src/games/chopperValley/buildings/models.ts'
import { furnish } from '../src/games/chopperValley/buildings/furniture.ts'
import { inside, landing, roomAt, walkAt, buildingWalk } from '../src/games/chopperValley/buildings/walking.ts'
import { overlaps } from '../src/games/chopperValley/buildings/interiors.ts'
import { movePanel, partitions } from '../src/games/chopperValley/buildings/privacy.ts'

function floors(site) {
  return Array.from({ length: site(0).floor.floors }, (_, i) => site(i))
}

const live = lots.flatMap((lot) => floors(walkAt(lot)))
const catalogue = buildingIds.flatMap((id) => floors(buildingWalk(id)))

test('a surveyed home has sleeping space, a bath, a place to cook and a seat for everyone who lives there', () => {
  const addresses = new Set(lots.filter((lot) => lot.household || lot.id === 'chalet'))
  for (const { home } of people) if (home.lot) addresses.add(home.lot)
  for (const lot of addresses) {
    const residents = people.filter((p) => p.home.lot === lot)
    const capacity = Math.max(residents.length, 1)
    const where = lot.household ?? buildings[lot.id].name
    const home = floors(walkAt(lot))
    // A baker cannot count the oven or the customer stools downstairs.
    const rooms = home.slice(lot === mainStreet.hardware.lot || lot === mainStreet.bakery.lot ? 1 : 0)
    const count = (item) => rooms.flatMap((nav) => nav.floor.props).filter((p) => p.item === item).length
    // Kit has the Bells’ couch for the summer. The family still needs all three beds.
    const couch = lot === riverside.cottage.lot && residents.some(p => p.id === 'kit')
    if (couch) assert.equal(count('sofa'), 1)
    assert.ok(count('bed') + 2 * (count('double') + count('bunk')) + Number(couch) >= capacity, where)
    assert.ok(count('chair') + 2 * count('bench') >= capacity, where)
    assert.ok(count('toilet') && count('basin') && (count('shower') || count('bath')), where)
    assert.ok(count('sink') && count('range') && (count('fridge') || count('icebox')), where)
  }
  const guest = walkAt(mainStreet.hotel.lot)(1).floor
  const suites = guest.rooms.filter((r) => r.name === 'Guest room')
  const baths = guest.rooms.filter((r) => r.name === 'Bathroom')
  assert.equal(suites.length, 4)
  for (const r of suites) assert.equal(baths.filter((b) => overlaps(b, r)).length, 1)
  const bell = walkAt(riverside.cottage.lot)(0).floor
  assert.equal(bell.rooms.filter((r) => r.name === 'Bedroom').length, 2)
  assert.equal(walkAt(neighbours.pilot.lot)(0).floor.props.filter((p) => p.item === 'charts').length, 1)
})

test('the Bells can walk behind the dining chairs and along the full kitchen counter', () => {
  const nav = walkAt(riverside.cottage.lot)(0)
  const sink = nav.floor.props.find((p) => p.item === 'sink')
  const aisle = sink.x + sink.w / 2 + 0.58
  const turn = { x: aisle, y: 1.39 }
  assert.ok(nav.direct({ x: 0, y: turn.y }, turn))
  for (const p of nav.floor.props) {
    if (!['sink', 'prep', 'fridge', 'range'].includes(p.item)) continue
    const working = { x: aisle, y: p.y }
    assert.ok(nav.direct(turn, working), p.item)
    assert.equal(roomAt(nav.floor, working), 'Kitchen')
  }
})

test('both farmhouses have a serving aisle from the hall around the table into the kitchen', () => {
  for (const address of [neighbours.orchard, neighbours.homestead]) {
    const nav = walkAt(address.lot)(0)
    const door = nav.floor.doors.find((d) => d.side && d.x === nav.floor.slabs[0].w / 2)
    assert.ok(door)
    const turn = { x: 1.86, y: door.y }
    assert.ok(nav.direct({ x: turn.x, y: -2.25 }, turn))
    assert.ok(nav.direct(turn, { x: door.x + 1.15, y: door.y }))
  }
})

test('the visible fittings are grounded and stay within the footprint used for walking', () => {
  const seen = new Map()
  for (const { floor: f } of [...live, ...catalogue]) {
    const windows = f.windows ?? (f.veranda ? [] : buildingMesh(f.id).windows)
    for (const p of f.props) {
      const { item, turn, w, d } = p
      const id = item + ' ' + turn
      if (!seen.has(id)) {
        const m = new Mesh()
        furnish(m, item, 0, 0, turn)
        let bottom = Infinity,
          top = -Infinity
        for (let i = 0; i < m.data.length; i += 5) {
          const [x, y, z] = m.data.slice(i, i + 3)
          bottom = Math.min(bottom, z)
          top = Math.max(top, z)
          // A flush hearth extends beyond the stove and can be stepped on.
          if (z > 0.025) assert.ok(Math.abs(x) <= w / 2 + 0.001 && Math.abs(y) <= d / 2 + 0.001, id)
        }
        assert.ok(bottom >= -0.001 && bottom <= 0.01, id)
        seen.set(id, top)
      }
      const top = seen.get(id)
      assert.ok(top <= f.height - 0.1, f.id + ' ' + id)
      // A desk below a window is useful. A full-height cupboard, shower
      // or clothes rail should leave the glass clear.
      if (top < 1.62) continue
      for (const pane of windows) {
        const side = Math.abs(Math.sin(pane.turn)) > 0.5
        const bottom = pane.z - f.z
        const gap = Math.abs(side ? p.x - pane.x : p.y - pane.y) - (side ? w : d) / 2
        const span = ((side ? d : w) + pane.w) / 2 - Math.abs(side ? p.y - pane.y : p.x - pane.x)
        if (gap > 0.39 || span < 0.25 || bottom + pane.h < 0.45) continue
        assert.ok(top <= bottom + 0.24, f.id + ' ' + id + ' in front of window')
      }
    }
  }
})

test('Blackwood furniture leaves both sides of every threshold and the loading aisles clear', () => {
  for (const nav of live) {
    const f = nav.floor
    const { w } = f.slabs[0]
    const start = f.level ? landing(f, -1) : { x: f.entry.x, y: f.entry.y - 2.04 }
    for (const r of f.rooms) {
      assert.ok(nav.route(start, r, Math.min(r.w, r.d) * 0.46).length, f.id + ' ' + r.name)
    }
    for (const door of f.doors)
      for (const offset of [-0.47, 0, 0.47])
        assert.ok(
          nav.clear({ x: door.x + (door.side ? offset : 0), y: door.y + (door.side ? 0 : offset) }),
          f.id,
        )
    for (const [i, p] of f.props.entries()) {
      const label = [f.id, f.level, p.item, p.x, p.y].join(' ')
      assert.ok(!f.walls.some((wall) => overlaps(p, wall)), label)
      assert.ok(!f.props.slice(i + 1).some((q) => overlaps(p, q)), label)
      assert.ok(!f.stair || !overlaps(p, f.stair, 0.05), label)
      if (f.sideShutter) assert.ok(!overlaps(p, { x: w / 2 - 0.53, y: 0, w: 1.06, d: 3 }), label)
    }
  }
})

// Try the centre and both ends of a fixture. Test a standing position
// just beyond its footprint, with a route from the entrance or landing.
function access(nav, p, relativeSide = 0) {
  const f = nav.floor
  const start = f.level ? landing(f, -1) : { x: f.entry.x, y: f.entry.y - 2.04 }
  const face = (p.turn + relativeSide) % 4
  const side = face % 2 === 1
  const sign = face === 0 || face === 3 ? 1 : -1
  const half = (side ? p.w : p.d) / 2
  for (const fraction of [0, -0.22, 0.22, -0.39, 0.39]) {
    const offset = fraction * (side ? p.d : p.w)
    const edge = { x: p.x + (side ? sign * half : offset), y: p.y + (side ? offset : sign * half) }
    for (const gap of [0.414, 0.341, 0.502]) {
      const q = { x: edge.x + (side ? sign * gap : 0), y: edge.y + (side ? 0 : sign * gap) }
      if (inside(f, q) && nav.clear(q) && nav.across(edge, q) && nav.route(start, q, 0.23).length) return true
    }
  }
  return false
}

test('walk to the working side of fittings and to both sides of a double bed', () => {
  const front = new Set([
    'toilet',
    'sink',
    'icebox',
    'kettle',
    'fridge',
    'basin',
    'shower',
    'washer',
    'range',
    'prep',
    'wardrobe',
    'dresser',
    'locker',
    'stove',
    'oven',
    'medicine',
    'hose',
    'tool',
    'books',
    'mail',
    'shelf',
    'parts',
    'pegs',
    'bootBench',
    'shoeRack',
    'board',
    'waterBench',
    'console',
    'tv',
    'fireMap',
    'climbingGear',
    'till',
    'radio',
    'bakeTable',
    'coolingRack',
    'espresso',
    'pantry',
    'keys',
    'packingDesk',
    'firstAid',
    'scales',
    'medicineBench',
    'linen',
    'cases',
    'turnout',
  ])
  for (const nav of [...live, ...catalogue])
    for (const p of nav.floor.props) {
      const label = [nav.floor.id, nav.floor.level, p.item, p.x, p.y].join(' ')
      if (front.has(p.item)) assert.ok(access(nav, p), label)
      if (p.item === 'double') assert.ok(access(nav, p, 1) && access(nav, p, 3), label)
      if (['bed', 'bunk', 'cot', 'bath'].includes(p.item))
        assert.ok(access(nav, p, 1) || access(nav, p, 3), label)
    }
})

test('each indoor task faces a nearby work surface on the correct floor', () => {
  for (const person of people)
    for (const stop of routine(person)) {
      if (!stop.action || !stop.lot) continue
      const nav = walkAt(stop.lot)(stop.level)
      const point = local(stop.lot, stop.x, stop.y)
      const dir = localVector(stop.lot, Math.cos(stop.face), Math.sin(stop.face))
      const label = person.name + ' ' + stop.action
      assert.ok(nav.clear(point), label)
      let target
      for (let d = 0.3; d < 0.98 && !target; d += 0.02) {
        const aim = { x: point.x + d * dir.x, y: point.y + d * dir.y, w: 0.01, d: 0.01 }
        if (nav.floor.walls.some((p) => overlaps(p, aim))) break
        target = nav.floor.props.find((p) => overlaps(p, aim))
      }
      assert.ok(target && target.item !== 'chair', label)
    }
})

test('the wet room door stays shut in passing, clears a crossing and waits for both walkers', () => {
  const floor = walkAt(neighbours.pilot.lot)(0).floor
  const [panel] = partitions(floor)
  const { x, y } = panel.door
  const dt = 1 / 120
  const walk = (across, along, vx, vy = 0) => ({ x: x + across, y: y + along, vx, vy })
  for (let i = -80; i <= 80; i++) {
    movePanel(panel, [walk(-0.47, i / 60, 0, 2)], dt)
    assert.equal(panel.progress, 0)
  }
  for (let i = 0; i <= 60; i++) movePanel(panel, [walk(-1.5 + i / 40, 0, 3)], dt)
  assert.equal(panel.progress, 1)
  for (let i = 0; i < 65; i++) movePanel(panel, [walk(i / 40, 0, 3), walk(0.1, 0, 0)], dt)
  assert.equal(panel.progress, 1)
  for (let i = 0; i < 65; i++) movePanel(panel, [], dt)
  assert.equal(panel.progress, 0)
  movePanel(panel, [walk(0, 0, 0)], 0)
  assert.equal(panel.progress, 1)
})

test('private rooms and each washroom cubicle have a sliding door, with no rug across the sill', () => {
  for (const { floor } of [...live, ...catalogue]) {
    const panels = partitions(floor)
    for (const r of floor.rooms) {
      if (!/^(Bathroom|Washroom|Guest room|Bedroom|Treatment|Studio apartment)$/.test(r.name)) continue
      const label = [floor.id, floor.level, r.name].join(' ')
      const opening = panels.filter(
        ({ door }) => Math.abs(door.x - r.x) <= r.w / 2 + 0.001 && Math.abs(door.y - r.y) <= r.d / 2 + 0.001,
      )
      const cubicles = floor.props.filter((p) => p.item === 'toilet' && overlaps(p, r))
      assert.ok(opening.length >= Math.max(1, cubicles.length), label)
      if (cubicles.length > 1)
        for (const p of cubicles)
          assert.ok(
            opening.some(({ door: d }) => !d.side && Math.abs(d.x - p.x) < 0.54),
            label,
          )
    }
    for (const door of floor.doors) {
      const sill = { x: door.x, y: door.y, w: door.side ? 0.2 : door.width, d: door.side ? door.width : 0.2 }
      assert.ok(
        floor.rugs.every((r) => !overlaps(r, sill)),
        floor.id + ' rug at door',
      )
    }
  }
})

test('light reaches the kitchen wing and both flats without lighting the shops below', () => {
  for (const lot of lots) {
    const [x, y, w, d] = roomLight(lot)
    for (const { floor } of floors(walkAt(lot)))
      for (const slab of floor.slabs)
        for (const side of [-1, 1])
          for (const end of [-1, 1]) {
            const point = worldPoint(lot, slab.x + side * (slab.w / 2 + 0.09), slab.y + end * (slab.d / 2 + 0.09))
            assert.ok(Math.abs(point.x - x) < w && Math.abs(point.y - y) < d, lot.id)
          }
  }
  const f = initialFlight()
  startFreeNight(f)
  const on = occupiedFloors(f)
  for (const shop of [mainStreet.bakery, mainStreet.hardware]) {
    const { lot } = shop
    const { tileSize } = moonBuildings
    const m = moonBuildings.tile(Math.floor(lot.x / tileSize), Math.floor(lot.y / tileSize))
    const [from, to] = m.facades.get(lot)
    let lit = 0
    for (let k = from * 5; k < to * 5; k += 5) {
      if (!(m.data[k + 4] > paneGlass && m.data[k + 4] < paneGlass + 1)) continue
      const circuit = m.data[k + 4] * lightScale % lightCapacity
      assert.equal(circuit, circuitFor(lot) + Number(m.data[k + 2] - lot.z > shop.h / 2))
      if (!on[circuit]) continue
      assert.ok(m.data[k + 2] - lot.z > shop.h / 2, shop.name)
      lit++
    }
    assert.ok(lit >= 6, shop.name)
  }
})

test('night free flight follows evening routines and switches each floor as residents leave or arrive', () => {
  const f = initialFlight()
  const mill = circuitFor(riverside.sawmill.lot)
  const leon = f.staff.find(a => a.profile.id === 'leon')
  const morning = leon.trip
  const on = occupiedFloors(f)
  assert.equal(on[mill], 1)
  startFreeNight(f)
  assert.ok(f.staff.every(a => a.trip.period === 'evening'))
  assert.equal(leon.trip.inside, neighbours.cole.lot)
  assert.equal(leon.trip.motion, 'eat')
  occupiedFloors(f, on)
  for (const shop of [riverside.sawmill, riverside.kiln, riverside.powerhouse, mainStreet.produce, mainStreet.bakery, mainStreet.hardware])
    assert.equal(on[circuitFor(shop.lot)], 0, shop.name)
  const nate = f.staff.find(a => a.profile.id === 'nate')
  assert.equal(on[circuitFor(nate.trip.inside)], 1)
  assert.equal(on[circuitFor(neighbours.pilot.lot)], 1)
  // A late shift at the mill changes both facades and interiors on the
  // next frame. The last worker leaving turns the lights out.
  const evening = leon.trip
  leon.trip = morning
  assert.equal(occupiedFloors(f, on)[mill], 1)
  leon.trip = evening
  assert.equal(occupiedFloors(f, on)[mill], 0)
})

test('Dam works has no stray light pool on the gravel', () => {
  const lamps = moonLamps()
  const at = (x, y) => lamps[(surfaceHeight / 2 + y) * surfaceWidth + surfaceOrigin + x]
  for (let y = 46; y <= 60; y++)
    for (let x = -696; x <= -680; x++) assert.equal(at(x, y), 0)
  assert.ok(at(8, 4) > 0, 'Riverside floodlight')
})
