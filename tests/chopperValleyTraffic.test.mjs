import { pedestrian } from './helpers/chopper-valley-people.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { chassis, drive, createDrive } from '../src/games/chopperValley/driving.ts'
import { initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { sealEnd, zebra, usingZebra } from '../src/games/chopperValley/townPaving.ts'
import { onStreet, verge } from '../src/games/chopperValley/roadSurface.ts'
import { createTraffic } from './helpers/chopper-valley-traffic.mjs'
import { updateTraffic } from '../src/games/chopperValley/traffic.ts'

// Project both vehicles onto the four body axes. Test every relative
// arrival time so a lucky gap in the starting traffic can't hide a cut corner.
function clearance(bus, car) {
  const x = car.x - bus.x,
    y = car.y - bus.y
  if (x * x + y * y > 100) return Infinity
  function gap(u, v) {
    const extent = (a, width) =>
      a.length * 0.5 * Math.abs(a.c * u + a.s * v) + width * Math.abs(a.c * v - a.s * u)
    return Math.abs(x * u + y * v) - extent(bus, 1.18) - extent(car, 0.96)
  }
  return Math.max(gap(bus.c, bus.s), gap(bus.s, -bus.c), gap(car.c, car.s), gap(car.s, -car.c))
}

test('the two-way road has room for a bus and an oncoming car through every bend', () => {
  const f={x:0,y:0,z:25,time:0,traffic:createTraffic()}
  const east=f.traffic.filter(a=>a.trip.lane==='east')
  const bus=east.find(a=>a.kind==='bus')
  const buses=[], cars=[], signals=[]
  for(let tick=0;tick<60*190;tick++){
    const signal=bus.signal
    f.time+=1/60
    updateTraffic(f,1/60)
    if(signal!==bus.signal) signals.push([bus.signal,bus.x,bus.speed])
    if(tick%4)continue
    for(const car of east){
      const {front,rear,halfTrack}=chassis[car.kind]
      for(const u of [-rear,front])for(const v of [-halfTrack,halfTrack]){
        const x=car.x+u*car.c-v*car.s,y=car.y+u*car.s+v*car.c
        // The test convoy turns back off-route west of the pump house.
        if (x < 119) continue
        assert.equal(onStreet(x, y), x <= sealEnd, `${car.kind} at ${x}, ${y}`)
        assert.equal(verge(x, y), 0, `${car.kind} on grass at ${x}, ${y}`)
      }
      if(car.x<119||car.x>574)continue
      if(car===bus)buses.push({...car})
      else if(car.kind==='sedan')cars.push({...car})
    }
  }
  // These are the only turns. Following the road through town isn't a turn.
  assert.deepEqual(signals.map(([s])=>s),[-1,0,-1,0])
  assert.ok(signals[0][1]>560&&signals[0][1]<574&&signals[0][2]>6.9)
  assert.ok(signals[2][1]>119&&signals[2][1]<135&&signals[2][2]>6.9)
  for(const direction of [1,-1]){
    let gap=Infinity
    for(const a of buses)if(a.c*direction>0)for(const b of cars)
      if(b.c*direction<0&&Math.abs(a.x-b.x)<10)gap=Math.min(gap,clearance(a,b))
    assert.ok(gap>.3&&gap<3,`Closest passing clearance ${gap} m`)
  }
})

function approach(x, speed) {
  const f = {...initialFlight(), traffic:createTraffic()},
    d = f.truck
  Object.assign(d, { x, y: 122.52, c: 1, s: 0, ready: true, blend: 1, speed })
  Object.assign(f.pilot, { mode: 'driving', focus: 1, x: d.x, y: d.y })
  const bus = f.traffic.find((a) => a.kind === 'bus')
  const input = { ...neutral(), walk: { x: 0, y: 0, across: 0, throttle: 0.69 } }
  return { f, d, bus, input, walker: pedestrian(f) }
}

test('holding steady throttle behind the bus settles without pulsing the brakes', () => {
  const { f, d, bus, input } = approach(280, 14)
  // Isolate moving traffic from the pedestrian stop.
  f.staff = f.staff.filter((a) => !a.crossing)
  // Hold the straight course until the road turns away from the pickup.
  for (let tick = 0; tick < 569; tick++) {
    const before = d.speed
    step(f, input)
    assert.ok(bus.x - d.x > 10)
    if (tick > 447) {
      assert.ok(Math.abs(d.speed - bus.speed) < 0.03)
      assert.ok(Math.abs(d.speed - before) * 60 < 0.02)
      assert.ok(!d.braking && d.power > 0 && d.power < 0.69)
    }
  }
})

test('drivers queue before the occupied zebra and move off with their doors shut', () => {
  for (const [x, v] of [
    [280, 14],
    [305, 8],
  ]) {
    const { f, d, bus, input, walker } = approach(x, v)
    let stopped = false
    for (let i = 0; i < 60 * 16; i++) {
      step(f, input)
      if (usingZebra(walker)) {
        assert.ok(d.x + 2.16 < zebra.x - zebra.halfWidth)
        assert.ok(bus.x + bus.length / 2 < zebra.x - zebra.halfWidth)
        assert.equal(bus.door, 0)
        assert.equal(bus.waiting, 0)
        if (!d.speed && !bus.speed) stopped = true
      }
    }
    assert.ok(stopped && walker.y > zebra.y + zebra.approach)
    assert.ok(d.x > zebra.x && bus.x > zebra.x)
  }
})

test('a pedestrian waits for a close pickup, then finishes crossing when the camera leaves', () => {
  const { f, d, input, walker } = approach(315, 13)
  while (d.x < zebra.x + 3 && f.time < 3) {
    step(f, input)
    assert.ok(!usingZebra(walker))
  }
  assert.ok(d.speed >= 13 && d.x >= zebra.x + 3)
  for (let i = 0; i < 180; i++) step(f, input)
  assert.ok(usingZebra(walker))
  for (let i = 0; i < 600; i++) step(f, input)
  assert.ok(d.x > zebra.x + 60)
  assert.ok(walker.y >= zebra.y + zebra.approach)
})

test('lift-off from 45 km/h slows the pickup progressively while braking still stops it shorter', () => {
  function coast(brake) {
    const d = { ...createDrive(), speed: 12.5 }
    let frames = 0
    while (frames++ < 600 && d.speed > 0) {
      drive(d, 'pickup', { steer: 0, throttle: 0, brake }, 1 / 60)
      if (!brake && frames === 120) assert.ok(d.speed > 6 && d.speed < 8)
    }
    assert.equal(d.speed, 0)
    return d.distance
  }
  const distance = coast(0)
  assert.ok(distance > 25 && distance < 36)
  assert.ok(coast(1) < distance * 0.4)
})

test('a hard bumper hit rebounds and settles while a glancing hit turns and slides along the rail', () => {
  function impact(x, y, yaw, speed) {
    const f = initialFlight(),
      d = f.truck
    Object.assign(d, { x, y, speed, c: Math.cos(yaw), s: Math.sin(yaw), ready: true, blend: 1 })
    Object.assign(f.pilot, { mode: 'driving', focus: 1, x, y, yaw })
    let contact
    for (let i = 0; i < 120; i++) {
      step(f, { ...neutral(), walk: { x: 0, y: 0, across: 0, throttle: 0 } })
      if (d.bumpTime >= 0 && !contact) contact = { ...d }
      if (d.x < 19) assert.ok(d.y + 1.86 * Math.abs(d.s) + 0.63 * Math.abs(d.c) < 11.61)
    }
    assert.ok(contact)
    return { contact, d }
  }
  const square = impact(16, 6, Math.PI / 2, 12)
  assert.ok(square.contact.speed < -0.5 && square.contact.speed >= -2.61)
  assert.ok(square.contact.pitchRate < -0.5 && square.d.y < square.contact.y - 0.45)
  assert.equal(square.d.speed, 0)
  assert.ok(Math.abs(square.d.pitch) < 0.01 && Math.abs(square.d.turn) < 0.01)
  const glancing = impact(14, 9, 0.34, 11)
  assert.ok(glancing.contact.speed > 7 && glancing.contact.slide < -0.6)
  assert.ok(glancing.d.x > 24 && glancing.d.turn < -0.12)
  assert.ok(Math.abs(glancing.d.slide) < 0.1 && Math.abs(glancing.d.spin) < 0.02)
})
