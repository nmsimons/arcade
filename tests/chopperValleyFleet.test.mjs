import assert from 'node:assert/strict'
import test from 'node:test'
import { dt, initialFlight } from '../src/games/chopperValley/flight.ts'
import { duskDuration, openDay } from '../src/games/chopperValley/daybook.ts'
import { firstMorning } from '../src/games/chopperValley/workingDay.ts'
import { updateWildlife } from '../src/games/chopperValley/wildlife.ts'
import { fleetModels, movement } from '../src/games/chopperValley/life.ts'
import { fuselage, helicopter, LiveMesh, Mesh } from '../src/games/chopperValley/geometry.ts'
import { trainer, utilityShip } from '../src/games/chopperValley/aircraft.ts'
import { highWing } from '../src/games/chopperValley/airplane.ts'
import { dinghy } from '../src/games/chopperValley/boats.ts'
import { drawDoors } from '../src/games/chopperValley/doors.ts'
import { ballContact } from '../src/games/chopperValley/ballContact.ts'
import { trafficWait, visitDuration } from '../src/games/chopperValley/boarding.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { createTraffic } from '../src/games/chopperValley/traffic.ts'
import { release } from '../src/games/chopperValley/parking.ts'
import { framing } from '../src/games/chopperValley/view.ts'
import { bays, deckHeight } from '../src/games/chopperValley/valley.ts'
import { vehicleDeck } from '../src/games/chopperValley/motorPool.ts'

const models = fleetModels(Mesh)

function range(data, axis, select = () => true) {
  let min = Infinity, max = -Infinity
  for (let i = 0; i < data.length; i += 5) {
    if (!select(data[i], data[i+1], data[i+2], data[i+3], data[i+4])) continue
    min = Math.min(min, data[i+axis])
    max = Math.max(max, data[i+axis])
  }
  assert.ok(Number.isFinite(min) && Number.isFinite(max))
  return [min, max]
}

test('every parked vehicle keeps its paint, tyre contact and full load height at flight distance', () => {
  for (const [i, car] of models.parked.entries()) {
    const bay = bays[i]
    assert.ok(car.small.length < car.full.length / 2, bay.name)
    for (const data of [car.small, car.full]) {
      assert.ok(data.length && data.length % 15 === 0 && data.every(Number.isFinite), bay.name)
      assert.ok(data.some((n, k) => k % 5 === 3 && n === bay.color), bay.name)
      const [bottom, top] = range(data, 2)
      assert.ok(Math.abs(bottom - (bay.tray ? .01 : .007)) < .001, bay.name)
      assert.ok(Math.abs(top - range(car.full, 2)[1]) < .025, bay.name)
      for (const side of [-1, 1]) {
        const [rear, front] = range(data, 0, (_, y, z) => z < .02 && (y - bay.y) * side > .4)
        assert.ok(front - rear > 2.3, bay.name)
      }
    }
    const pane = car.full.findIndex((n, k) => k % 5 === 4 && n === 6)
    assert.ok(pane > 4)
    for (let i = pane; i < car.full.length; i += 5) assert.equal(car.full[i], 6)
  }
})

test('only the pilot’s SUV has wide enamel rims, including the matched spare', () => {
  const enamel = data => data.reduce((n, value, i) => n + Number(i % 5 === 3 && value === 0xfff6df), 0)
  const breadth = data => {
    const [min, max] = range(data, 1, (x, y, z, color) => color === 0x202327)
    return max - min
  }
  const suv = models.pickup
  const rim = enamel(suv.gear.wheels[0].mesh.data)
  assert.ok(rim > 0)
  for (const wheel of suv.gear.wheels) {
    assert.equal(enamel(wheel.mesh.data), rim)
    assert.ok(enamel(wheel.distant.data) > 0)
    assert.ok(breadth(wheel.mesh.data) > .29)
  }
  assert.equal(enamel(suv.leaves.at(-2).panel.data), rim)
  for (const { full, small } of models.parked) {
    assert.equal(enamel(full), 0)
    assert.equal(enamel(small), 0)
  }
  for (const model of [models.hydro(), models.bus, models.timber, models.freight, models.ambulance,
    models.car, models.sedan, ...models.wagons, ...models.saloons]) {
    for (const wheel of model.gear.wheels) {
      assert.equal(enamel(wheel.mesh.data), 0)
      assert.equal(enamel(wheel.distant.data), 0)
      assert.ok(breadth(wheel.mesh.data) < .28)
    }
  }
})

test('headlights, brake lights and indicators sit inside their own lamp housings', () => {
  for (const model of [models.pickup, models.car, models.sedan, models.hydro(),
    models.timber, models.freight, models.bus, models.ambulance]) {
    const { data } = model.closed ?? model.body
    for (const [kind, [x, y, z, w, h]] of Object.entries(model.gear.lights)) {
      for (const side of [-1, 1]) {
        const lens = (u, v, t, c) => {
          if (Math.abs(x - u) > .002 || Math.abs(side * y - v) > w * .62 || Math.abs(z - t) > .21) return false
          // A white headlamp, red brake lens or amber indicator on
          // the correct face. Allow for different paints across the fleet.
          const r = c >> 16, g = (c >> 8) & 255
          return kind === 'beam' ? g > 218 : kind === 'brake' ? r > 130 && g < 74 : r > 222 && g > 96 && g < 193
        }
        const [left, right] = range(data, 1, lens)
        const [bottom, top] = range(data, 2, lens)
        // Allow for the faceted perimeter of a round lamp.
        assert.ok(left <= side * y - w * .46 && right >= side * y + w * .46, kind)
        assert.ok(bottom <= z - (h || w) * .46 && top >= z + (h || w) * .46, kind)
      }
    }
  }
})

test('drivers sit on the left with boots at floor height and both hands on the wheel', () => {
  for (const [model, roof] of [[models.car, 1.52], [models.sedan, 1.453], [models.bus, 2.841],
    [models.ambulance, 2.268], [models.timber, 2.519], [models.freight, 2.519]]) {
    const { seat } = model.gear, { data } = model.driver(32)
    const [sole, crown] = range(data, 2)
    assert.ok(seat.y < 0 && Math.abs(sole - seat.floor) < .01 && crown + .04 < roof)
    for (const angle of [.48, Math.PI - .48]) {
      const [x, y, z] = seat.wheel(angle)
      let gap = Infinity
      for (let i = 0; i < data.length; i += 5) {
        gap = Math.min(gap, Math.hypot(data[i] - x, data[i+1] - y, data[i+2] - z))
      }
      assert.ok(gap < .08)
    }
  }
})

test('the driver really vacates the cab while the bus driver stays seated as passengers get out', () => {
  const f = initialFlight(), live = new LiveMesh()
  const view = { ...framing(f, 0, 1100, 760, false), zoom: 80, centerX: 0, centerY: 0, centerZ: 1 }
  for (const name of ['bus', 'car', 'sedan', 'ambulance', 'timber', 'freight']) {
    const freight = name === 'freight'
    f.traffic = createTraffic([{ lane: 'trunk', kind: freight ? 'timber' : name, freight, start: 123, speed: 0 }])
    const car = f.traffic[0]
    Object.assign(car, { x: 0, y: 0, z: .01, c: 1, s: 0, slope: 0 })
    // Track the driver's own clothing and skin tones. Exclude any
    // colours that also appear on the vehicle, seats or wheels.
    const model = models[name], driver = model.driver(name === 'bus' ? 48 : 32)
    const paint = mesh => mesh.data.filter((_, i) => i % 5 === 3)
    const colors = new Set(paint(driver))
    for (const mesh of [model.closed, ...model.gear.wheels.map(w => w.mesh)]) {
      for (const color of paint(mesh)) colors.delete(color)
    }
    const aboard = time => {
      car.waiting = trafficWait + time
      live.length = live.parts.length = 0
      live.pixelsPerMetre = view.zoom
      movement(live, f, view, models)
      const part = live.parts.find(p => p.key === car)
      const data = live.buffer.subarray(part.first * 5, part.end * 5)
      return data.filter((n, i) => i % 5 === 3 && data[i-2] < 0 && colors.has(n)).length
    }
    const seated = aboard(0), walking = aboard(4.6)
    assert.ok(seated > 0)
    assert.equal(aboard(visitDuration + .01), seated, name)
    assert.equal(walking, name === 'bus' ? seated : 0, name)
  }
})

test('one parked vehicle changes detail and can leave its original space without leaving its windows behind', () => {
  const f = initialFlight(), truck = f.parking.cars.find(c => c.id === 'service')
  const site = bays[truck.index], live = new LiveMesh()
  const sample = (zoom) => {
    live.length = live.parts.length = 0
    live.pixelsPerMetre = zoom
    const view = { ...framing(f, 0, 1100, 760, false), zoom, centerX: truck.x, centerY: truck.y, centerZ: truck.z + 1 }
    movement(live, f, view, models)
    const parts = live.parts.filter(p => p.key === site)
    assert.equal(parts.length, 1)
    return live.buffer.slice(parts[0].first * 5, parts[0].end * 5)
  }
  const close = sample(65)
  assert.equal(sample(4).length, close.length)
  assert.ok(sample(1).length < close.length / 2)
  release(f, truck)
  Object.assign(truck, { x: truck.x + 11, y: truck.y + 6, c: 0, s: 1 })
  const moved = sample(65)
  assert.equal(moved.length, close.length)
  for (const glass of [false, true]) {
    const [min, max] = range(moved, 0, (x, y, z, c, material) => (material === 6) === glass)
    assert.ok(min > truck.x - 1.4 && max < truck.x + 1.4)
  }
})

test('balls and boots agree on the working loads in trays and on roof racks', () => {
  const f = initialFlight()
  for (const [id, a, b] of [
    ['campers', -.75, -.255], ['tools', -.65, .18], ['pump', -1.452, .19], ['hydro', -1.452, -.19],
    ['wool', -1.47, .17], ['mill', -1.46, .07], ['herd', -1.077, .328], ['felling', -1.4, .2],
    ['engine', -1, .346], ['engine', 1.8, .42], ['engine', 1.8, -.04], ['engine', -1.36, .65],
    ['engine', 2.21, .15], ['engine', -2.911, 0], ['engine', 3.1, 0], ['aid', .39, .15],
    ['service', -1.8, -.4], ['workshop', -1.57, .06], ['mechanic', -1.15, .27],
  ]) {
    const car = f.parking.cars.find(c => c.id === id)
    const x = car.x + a * car.c, y = car.y + b * car.c
    const top = deckHeight(x, y, 0, false, f.parking)
    assert.ok(Math.abs(top - vehicleDeck(car, a, b) - car.z) < .001, id)
    assert.ok(ballContact(f, x, y, top + .026), id)
    assert.ok(!ballContact(f, x, y, top + .105), id)
  }
})

test('the depot car and delivery lorry always use their own roofs for rebounds', () => {
  const f = initialFlight()
  const car = f.parking.cars.find(c => c.id === 'freight')
  const saloon = () => ballContact(f, car.x, car.y, car.z + 1.59)
  assert.ok(saloon())
  f.traffic = createTraffic([{ lane: 'trunk', start: 1, speed: 0, kind: 'timber', freight: true }])
  const truck = f.traffic[0]
  Object.assign(truck, { x: 5, y: 3, z: .01, c: 1, s: 0, slope: 0 })
  assert.ok(ballContact(f, truck.x, truck.y, truck.z + 3.19))
  assert.ok(saloon())
})

test('working shutters, hatch and cargo leaves stay separate from the driver’s door', () => {
  const at = id => models.parked[bays.findIndex(b => b.id === id)].model
  const shutters = at('engine').leaves.filter(l => l.motion === 'shutter')
  assert.equal(shutters.length, 4)
  for (const leaf of shutters) assert.ok(leaf.panel.data.length)
  assert.equal(at('market').leaves.filter(l => l.motion === 'lift').length, 1)
  const haul = models.freight
  assert.equal(haul.leaves[haul.door].face, 'left')
  assert.deepEqual(haul.leaves.slice(-2).map(l => [l.face, l.motion]), [['rear','reverse'],['rear','hinge']])
  const parked = new Mesh(), loading = new Mesh()
  drawDoors(parked, haul, 0)
  drawDoors(loading, haul, 1, 2)
  const cab = haul.leaves[0].panel.data.length + haul.leaves[1].panel.data.length
  assert.deepEqual(loading.data.slice(0, cab), parked.data.slice(0, cab))
  assert.ok(range(loading.data, 0)[0] < range(parked.data, 0)[0] - .75)
})

test('a parked helicopter outside the shot keeps the pilot, their parcel and the mission cue in view', () => {
  const f = initialFlight(), live = new LiveMesh()
  Object.assign(f.pilot, { mode: 'walking', x: 350, y: 132, z: 0, focus: 1 })
  stand(f.pilot)
  Object.assign(f.kit, { place: 'ground', x: 349, y: 132, z: .01 })
  live.subject = f.kit
  const view = { ...framing(f, 0, 1100, 760, false, false, 0), zoom: 80, centerX: 350, centerY: 132, centerZ: 1 }
  const cue = Float32Array.of(349, 132, 0, 0xdaa037, 0, 349, 133, 0, 0xdaa037, 0, 350, 132, 0, 0xdaa037, 0)
  f.truck.tracks.puffs.push({ start: f.time, x: 351, y: 132, z: 0, smoke: true, intensity: 1 })
  helicopter(f, 0, view, live, 1, false, false, cue)
  assert.equal(live.aircraftStart, live.solidLength)
  assert.ok(live.pilotEnd > live.bodyStart && live.subjectEnd > live.subjectStart)
  assert.deepEqual(live.buffer.subarray(live.solidLength, live.solidLength + cue.length), cue)
  assert.ok(live.buffer.subarray(live.solidLength + cue.length, live.length).includes(0xdde3e4))
  // The helicopter can be tiny and still in frame. Zooming out must
  // bring it back with its shadow, regardless of the distance in metres.
  const wide = { ...view, zoom: 1, c: 1, s: 0, centerX: 175, centerY: 66, overhead: 1 }
  helicopter(f, 0, wide, live)
  assert.ok(live.shadowLength > live.aircraftStart)
})

test('birds stop circling after dusk while the cattle stay active', () => {
  const f = initialFlight()
  f.day = openDay(firstMorning(), [])
  f.day.dusk = 0
  f.time = duskDuration
  const { flocks, herds } = f.wildlife
  const birds = structuredClone(flocks)
  const cow = herds[0].cows[0], timer = cow.timer
  updateWildlife(f, dt)
  assert.deepEqual(flocks, birds)
  assert.notEqual(cow.timer, timer)
  f.day.dusk = null
  updateWildlife(f, dt)
  for (const [i, group] of flocks.entries()) assert.ok(group.birds[0].beat > birds[i].birds[0].beat)
})

test('gulls and hawks leave the sky and shadow pass at night and return in daylight', () => {
  const f = initialFlight(), live = new LiveMesh()
  const flocks = f.wildlife.flocks
  for (const hawk of [false, true]) {
    const group = flocks.find(g => g.hawk === hawk)
    const { x, y, z } = group.birds[0]
    const view = { ...framing(f, 0, 1100, 760, false), centerX: x, centerY: y, centerZ: z }
    const shadowSize = night => {
      helicopter(f, 0, view, live, 1, night)
      return live.shadowLength
    }
    f.wildlife.flocks = []
    const emptyDay = shadowSize(false), emptyNight = shadowSize(true)
    f.wildlife.flocks = [group]
    assert.equal(shadowSize(true), emptyNight)
    assert.ok(shadowSize(false) > emptyDay)
  }
})

test('both helicopters glaze all doors after the opposite frame and mount their night lights on the airframe', () => {
  for (const ship of [utilityShip, trainer]) {
    const model = fuselage(ship)
    const data = model.shut.data
    const first = data.findIndex((n, i) => i % 5 === 4 && n === 6)
    assert.ok(first > 4)
    for (let i = first; i < data.length; i += 5) assert.equal(data[i], 6)
    for (const leaf of model.glazing.leaves) assert.ok(leaf.panel.data.length)
    const f = Object.assign(initialFlight(), { aircraft: ship, x: 0, y: 0, z: 0, yaw: 0, time: .22 })
    f.engine.stage = 'running'
    const live = new LiveMesh()
    const batch = helicopter(f, 0, undefined, live, 1, true).subarray(live.aircraftStart, live.shadowLength)
    for (const color of [0xff5935, 0x65ffc2, 0xff7050]) {
      const select = (_, y, z, c, material) => c === color && material === 28
      const [min, max] = range(batch, 0, select)
      assert.ok(min > ship.tail - .4 && max < ship.nose)
      if (color === 0xff7050) {
        assert.ok(Math.abs(range(batch, 2, select)[0] - ship.beacon - 1.45) < .005)
        assert.ok(max < ship.tail)
      }
    }
  }
})

test('the school wing and the three thwarts keep the established standing heights', () => {
  const plane = new Mesh()
  highWing(plane, 0x228599)
  assert.deepEqual(range(plane.data, 1), [-5.26, 5.26])
  assert.equal(range(plane.data, 2, (_, y) => Math.abs(y) > 3)[1], 2.23)
  for (const id of ['dispatchBoat','surveyBoat','southBoat']) {
    const hull = new Mesh()
    dinghy(hull, id)
    assert.ok(hull.data.every(Number.isFinite))
    for (const x of [-1.357, -.123, .911]) {
      const [a, b] = range(hull.data, 1, (u, _, z) => Math.abs(u - x) < .18 && Math.abs(z - .475) < .001)
      assert.ok(a < -.7 && b > .7)
    }
  }
})
