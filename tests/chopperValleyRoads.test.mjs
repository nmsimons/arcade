import assert from 'node:assert/strict'
import test from 'node:test'
import { createDrive, drive } from '../src/games/chopperValley/driving.ts'
import { initialFlight } from '../src/games/chopperValley/flight.ts'
import { helicopter, LiveMesh, Mesh, riversideBuilding } from '../src/games/chopperValley/geometry.ts'
import { truckSteer } from '../src/games/chopperValley/input.ts'
import { laneWear, onDeck, onStreet, verge } from '../src/games/chopperValley/roadSurface.ts'
import { station } from '../src/games/chopperValley/scenery.ts'
import { yards } from '../src/games/chopperValley/yards.ts'
import { bridgeToe, track } from '../src/games/chopperValley/roadSurvey.ts'
import { apronPaving, turnPaving, onAccess } from '../src/games/chopperValley/riversidePaving.ts'
import { cargo, caseStop } from '../src/games/chopperValley/dispatchBay.ts'
import { riverside } from '../src/games/chopperValley/district.ts'
import { bays } from '../src/games/chopperValley/motorPool.ts'
import { place } from '../src/games/chopperValley/parking.ts'
import { free } from '../src/games/chopperValley/vehicleContact.ts'
import { villageRoad,streetLevel } from '../src/games/chopperValley/townPaving.ts'
import { freightYard } from '../src/games/chopperValley/freightYard.ts'
import { createTraffic, village } from './helpers/chopper-valley-traffic.mjs'
import { createTraffic as placeVehicles, updateTraffic } from '../src/games/chopperValley/traffic.ts'
import { bridge, ground, lanes, nearbyTrees, obstruction, pads, streetGround, throughRoads, walkingHeight } from '../src/games/chopperValley/valley.ts'

const world = () => ({ x: 0, y: 0, z: 25, time: 0, traffic: createTraffic() })
function advance(f, frames) {
  for (let i = 0; i < frames; i++) {
    f.time += 1 / 60
    updateTraffic(f, 1 / 60)
  }
}

test('the two-way highway to town clears East Field and the farm', () => {
  const pad = pads.find((site) => site.name === 'East field')
  for (const lane of [lanes[2], lanes[11]]) {
    assert.ok(throughRoads.has(lane))
    for (let i = 1; i < lane.length; i++) {
      const [x, y] = lane[i - 1],
        [u, v] = lane[i]
      const length = Math.hypot(u - x, v - y)
      for (let d = 0; d < length; d++) {
        const a = x + ((u - x) * d) / length,
          b = y + ((v - y) * d) / length
        assert.ok(Math.hypot(a - pad.x, b - pad.y) > 11)
        assert.equal(obstruction(a, b, 3.2), 0)
        assert.equal(ground(a, b), 0)
        for (const tyre of [-2.15, 2.15]) {
          assert.equal(verge(a - ((v - y) * tyre) / length, b + ((u - x) * tyre) / length), 0)
        }
      }
    }
  }
  assert.equal(onDeck(bridge.x, bridge.y), true)
  assert.equal(onStreet(312, 119), true)
  assert.equal(onStreet(312, 101), false)
  assert.equal(verge(10.6, 8.6), 0)
})

test('tarmac stops shortest, grass scrubs speed, and an incline loads the engine', () => {
  function run(grass, paved, brake, slope = 0) {
    const car = { ...createDrive(), speed: 13 }
    for (let i = 0; i < 180; i++)
      drive(car, 'pickup', { throttle: 0, steer: 0, brake }, 1 / 60, { grass, paved, slope })
    return car.distance
  }
  const gravel = run(0, false, 1)
  assert.ok(run(0, true, 1) < gravel && run(1, false, 1) > gravel)
  assert.ok(run(1, false, 0) < run(0, false, 0))
  assert.ok(run(0, false, 0, 0.07) < run(0, false, 0, -0.07))
})

test('steering is independent of stick fore and aft travel, with a quiet centre', () => {
  const steer = (x, y) => truckSteer(new Set(), { axes: [x, y] })
  assert.equal(steer(0.12, 0), 0)
  assert.ok(steer(0.45, 0) > 0 && steer(0.45, 0) < 0.35)
  assert.equal(steer(0.45, 1), steer(0.45, 0))
  assert.equal(steer(-1, 0), -1)
  assert.equal(truckSteer(new Set(['KeyD'])), 1)
})

test('a driver brakes around a bend, holds behind the pickup with doors shut, and resumes', () => {
  // Just past the last house, the road turns out of sight toward Riverside.
  const bend = () => ({ ...world(), traffic: placeVehicles([village(278, 'sedan', 9, -1)]) })
  const free = bend(), f = bend()
  advance(free, 133) // A stationary pickup 20 m up the curved lane.
  const car = f.traffic[0]
  const parked = (f.truck = { ...free.traffic[0], speed: 0 })
  assert.ok(Math.abs((parked.x - car.x) * car.s - (parked.y - car.y) * car.c) > 4)
  const initial = car.speed
  advance(f, 6)
  assert.ok(car.speed < initial && car.braking)
  advance(f, 360)
  assert.equal(car.speed, 0)
  const gap = Math.hypot(car.x - parked.x, car.y - parked.y)
  assert.ok(gap > 5 && gap < 8)
  const position = car.station
  advance(f, 480)
  assert.equal(car.station, position)
  assert.equal(car.waiting, 0)
  assert.equal(car.door, 0)
  f.truck = undefined
  advance(f, 90)
  assert.ok(car.speed > 3)
})

test('timber traffic can pass a pickup parked in the opposite lane of the bridge', () => {
  const f = world()
  f.truck = { x: bridge.x + 1.35, y: bridge.y, c: 0, s: -1, z: bridge.height, speed: 0 }
  const truck = f.traffic.find((a) => a.kind === 'timber' && a.s > 0)
  assert.ok(truck.y < bridge.y - bridge.length / 2)
  for (let i = 0; i < 420; i++) {
    advance(f, 1)
    assert.ok(truck.speed > 8)
    if (Math.abs(truck.y - bridge.y) < 3) assert.ok(f.truck.x - truck.x > 2.5)
  }
  assert.ok(truck.y > bridge.y + bridge.length / 2)
})

test('a spinning rotor changes the blur but never strobes the shadow geometry', () => {
  const f = initialFlight(),
    stream = new LiveMesh()
  function pose(phase) {
    f.phase = phase
    const mesh = helicopter(f, 0, undefined, stream)
    assert.ok(stream.shadowLength > stream.aircraftStart)
    return {
      shadow: mesh.slice(0, stream.shadowLength),
      rotor: mesh.slice(stream.shadowLength, stream.solidLength),
    }
  }
  const a = pose(0),
    b = pose(0.7)
  assert.deepEqual(a.shadow, b.shadow)
  assert.notDeepEqual(a.rotor, b.rotor)
})

// Test the submitted triangles. Even two patches of the same colour
// can flash along a shared plane as the camera moves.
function roadFaces(build, accept) {
  const mesh = new Mesh()
  build(() => mesh)
  const d = mesh.data,
    faces = []
  for (let i = 0; i < d.length; i += 15) {
    const z = d[i + 2]
    if (!accept(d[i + 4], z) || d[i + 7] !== z || d[i + 12] !== z) continue
    const points = [i, i + 5, i + 10].map((n) => [Math.fround(d[n]), Math.fround(d[n + 1])])
    const x = points.map(([x]) => x),
      y = points.map(([, y]) => y)
    faces.push({
      z,
      points,
      left: Math.min(...x),
      right: Math.max(...x),
      near: Math.min(...y),
      far: Math.max(...y),
    })
  }
  return faces.sort((a, b) => a.left - b.left)
}

function side([x, y], [u, v], [a, b]) {
  return (u - x) * (b - y) - (v - y) * (a - x)
}

test('Riverside has a continuous sealed surface from the bridge past both turns', () => {
  const mesh = new Mesh()
  station(() => mesh)
  yards(() => mesh)
  const paving = []
  for (let i = 0; i < mesh.data.length; i += 15) {
    const [x, y, , colour, material] = mesh.data.slice(i, i + 5)
    if (x < -15 || x > 45 || y < 3 || y > 42) continue
    if (material === 19) {
      if (x > 0 && y < 36) assert.equal(colour & 255, 128, 'gravel over the junction at ' + [x, y])
    } else if (material !== 3 || (colour !== 0x565f62 && colour !== 0x4a5457)) continue
    paving.push([0, 5, 10].map(offset => mesh.data.slice(i + offset, i + offset + 3)))
  }
  for (const tri of [...apronPaving, ...turnPaving]) {
    assert.ok(side(...tri) > 0, 'folded corner at ' + tri[1])
    const [x, y] = [0, 1].map(i => tri.reduce((s, v) => s + v[i] / 3, 0))
    assert.ok(onAccess(x, y))
    assert.ok(paving.some(face => face.every(([u, v], i) => tri[i][0] === u && tri[i][1] === v)))
  }
  function check(x, y) {
    assert.ok(onStreet(x, y), 'unsealed at ' + [x, y])
    assert.equal(verge(x, y), 0)
    assert.ok(paving.some(tri => tri.every((a, i) => side(a, tri[(i + 1) % 3], [x, y]) >= -1e-6)),
      'gap in the road mesh at ' + [x, y])
  }
  for (let y = bridgeToe; y <= 38; y += .25)
    for (const dx of [-2, 0, 2]) check(track(y) + dx, y)
  assert.ok(nearbyTrees(24.42, 27.55).every(t => Math.hypot(t.x - 24.42, t.y - 27.55) > 3))
  assert.equal(onStreet(0, 0), false, 'the shared H is still a legal landing')
  const f = initialFlight()
  // Both sides of a pickup clear the parking spaces and the central rail.
  for (const [start, end, y] of [[7.8, 18, 5.88], [7, 25, 13.9], [-10, 6, 9.2]]) {
    for (let x = start; x <= end; x += .25) {
      for (const dy of [-1, 0, 1]) {
        check(x, y + dy)
        assert.ok(free(f, x, y + dy, streetGround(x, y + dy)), 'obstacle at ' + [x, y + dy])
      }
    }
  }
})

test('the hospital awning clears the ambulance from the rear step through the exit', () => {
  const aid = bays.find(bay => bay.id === 'aid')
  const hospital = new Mesh()
  riversideBuilding(hospital, riverside.surgery)
  const rear = aid.x - aid.length / 2 - .45
  const halfWidth = aid.width + .4
  for (let i = 0; i < hospital.data.length; i += 5) {
    const [x, y, z] = hospital.data.slice(i, i + 3)
    if (x >= rear && Math.abs(y - aid.y) <= halfWidth)
      assert.ok(z > aid.height + .4, 'structure in ambulance bay at ' + [x, y, z])
  }
  // Check actual contacts independently, ignoring the parked vehicle itself.
  const f = initialFlight()
  const ambulance = f.parking.cars.find(car => car.id === aid.id)
  for (let x = aid.x; x <= track(aid.y); x += .2)
    assert.ok(place(f, ambulance, x, aid.y), 'blocked rolling out of the bay at ' + x)
  for (let x = rear; x <= track(aid.y); x += .2)
    for (const side of [-1, 0, 1]) {
      const y = aid.y + side * aid.width
      assert.ok(free(f, x, y, 0), 'blocked ambulance at ' + [x, y])
      assert.ok(onStreet(x, y))
    }
})

test('the flight cases sit on the Dispatch hardstand and leave the former approach clear', () => {
  for (const { x, y, h } of cargo) {
    assert.ok(onAccess(x, y))
    assert.equal(walkingHeight(x, y, 5), h)
    assert.equal(obstruction(x, y, 0), h)
  }
  assert.ok(onAccess(caseStop.x, caseStop.y))
  assert.equal(obstruction(caseStop.x, caseStop.y, .32), 0)
  for (const y of [10.45, 12.59]) {
    assert.ok(onStreet(-9.55, y))
    assert.equal(obstruction(-9.55, y, 1.5), 0)
  }
})

test('side tracks dissolve into a T junction while the continuous road keeps its wheel paths', () => {
  const branch = lanes[15], trunk = lanes.at(-1)
  const wear = branch.map(([x, y]) => laneWear(branch, x, y))
  assert.equal(wear[0], 0)
  assert.ok(wear.some((w) => w > 0 && w < 1))
  assert.equal(wear[30], 1)
  assert.ok(laneWear(trunk, ...branch[0]) > 0.5)

  // Inspect both edges across the shared end of the two western surveys.
  const mesh = new Mesh()
  station(() => mesh)
  const [x, y] = lanes[9][0]
  const edges = new Map()
  for (let i = 0; i < mesh.data.length; i += 5) {
    const [u, v, z, rgb, material] = mesh.data.slice(i, i + 5)
    if (material !== 19 || Math.abs(Math.hypot(u - x, v - y) - 3.45) > 1e-5) continue
    assert.equal((rgb >> 8) & 255, 255)
    const key = [u, v].join(',')
    if (!edges.has(key)) edges.set(key, new Set())
    edges.get(key).add(z)
  }
  assert.equal(edges.size, 2)
  for (const levels of edges.values()) assert.equal(levels.size, 2)
})

test('road patches meet without competing for the same depth', () => {
  const approaches = roadFaces(station, (m) => m === 19)
  const receiving = roadFaces(freightYard, (m, z) => m===21 && z===0.033)
  assert.ok(approaches.length > 1000)
  assert.equal(receiving.length, 2, 'only the loading stand is separate from the through road')
  function separated(a, b) {
    const winding = Math.sign(side(...a))
    return a.some((v, i) => b.every((p) => side(v, a[(i + 1) % 3], p) * winding <= 0.00001))
  }
  for (const faces of [approaches,receiving]) {
    for (const [i, a] of faces.entries()) {
      for (let j = i + 1; j < faces.length && faces[j].left < a.right; j++) {
        const b = faces[j]
        if (a.z !== b.z || a.far <= b.near || a.near >= b.far) continue
        assert.ok(separated(a.points, b.points) || separated(b.points, a.points), JSON.stringify({ a, b }))
      }
    }
  }
})

test('one road of constant width carries through town with both shoulders and boots at the rendered height',()=>{
  const road=roadFaces(station,m=>m===19)
  for(const [x,y] of villageRoad){
    // Both edges occur at the same radius in the actual submitted ribbon.
    const edges=new Set()
    for(const {points} of road)for(const [u,v] of points)
      if(Math.abs(Math.hypot(u-x,v-y)-3.45)<.0001)edges.add([u,v].join())
    assert.equal(edges.size,2,`road edge at ${x},${y}`)
    for(const offset of [-3.38,-2.89,0,2.89,3.38]){
      const top=road.filter(({points})=>{
        const sign=Math.sign(side(...points))
        return sign&&points.every((a,i)=>side(a,points[(i+1)%3],[x,y+offset])*sign>=-.0001)
      })
      const z=Math.max(...top.map(t=>t.z))
      assert.equal(z,streetLevel,`road at ${x},${y+offset}`)
      assert.equal(streetGround(x,y+offset),z)
      assert.equal(onStreet(x,y+offset),Math.abs(offset)<=2.89)
    }
    for(const sign of [-1,1])assert.equal(streetGround(x,y+sign*3.56),0)
  }
})
