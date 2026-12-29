import assert from 'node:assert/strict'
import test from 'node:test'
import { workingSession } from '../src/games/chopperValley/autosave.ts'
import { local } from '../src/games/chopperValley/buildings/axes.ts'
import { walkAt } from '../src/games/chopperValley/buildings/walking.ts'
import { workingPose } from '../src/games/chopperValley/chores.ts'
import { commute, stationPoint } from '../src/games/chopperValley/commute.ts'
import { converse, startConversation } from '../src/games/chopperValley/conversation.ts'
import { reportForDuty, takeWalk, walkBetween } from '../src/games/chopperValley/dailyLife.ts'
import { checkBoard, settle, updateRadio } from '../src/games/chopperValley/daybook.ts'
import { hospitalGarden } from '../src/games/chopperValley/district.ts'
import { stations } from '../src/games/chopperValley/destinations.ts'
import { pause, trail } from '../src/games/chopperValley/errands.ts'
import { dt, neutral } from '../src/games/chopperValley/flight.ts'
import { checkJobs, jobSites, order, selectJob } from '../src/games/chopperValley/jobs.ts'
import { movingLights } from '../src/games/chopperValley/lights.ts'
import { cabDoor } from '../src/games/chopperValley/pickup.ts'
import { release, updateParking } from '../src/games/chopperValley/parking.ts'
import { cabClock } from '../src/games/chopperValley/serviceRoad.ts'
import { people } from '../src/games/chopperValley/residents.ts'
import { nearbyPerson, updateStaff } from '../src/games/chopperValley/staff.ts'
import { story } from '../src/games/chopperValley/story/book.ts'
import { itinerary } from '../src/games/chopperValley/story/itinerary.ts'
import { schedule, takeOffDay } from '../src/games/chopperValley/story/planning.ts'
import { rehearseVisit } from '../src/games/chopperValley/story/practice.ts'
import { periods } from '../src/games/chopperValley/story/schema.ts'
import { validateStory } from '../src/games/chopperValley/story/validate.ts'
import { framing } from '../src/games/chopperValley/view.ts'
import { firstMorning, startDay } from '../src/games/chopperValley/workingDay.ts'

const day = (number) => startDay({ ...firstMorning(), number })
const person = (f, id) => f.staff.find((a) => a.profile.id === id)
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
function advance(f, seconds, check) {
  for (let i = 0; i < seconds / dt; i++) {
    f.time += dt
    if (f.parking.mask) updateParking(f, dt)
    updateStaff(f, dt)
    check?.()
  }
}

function practice(number) {
  let value = JSON.stringify({ morning: { ...firstMorning(), number } })
  const store = {
    getItem: () => value,
    setItem: (_, data) => {
      value = data
    },
  }
  const s = workingSession(store)
  return {
    f: s.flight,
    resume(edit) {
      s.save()
      if (edit) {
        const save = JSON.parse(value)
        edit(save.state)
        value = JSON.stringify(save)
      }
      const fresh = workingSession(store)
      assert.equal(fresh.warning, '')
      assert.ok(fresh.resumed)
      return fresh.flight
    },
  }
}

test('a pre-timeline hotel walk cannot reset the shift when the guest has a new pickup', () => {
  const game = practice(3)
  const { f } = game
  f.time = 32
  f.engine.fuel = 118
  const loaded = game.resume((state) => {
    delete state.dog
    delete state.pepper
    const guest = state.staff.find((a) => a.id === 'sylvie')
    // The previous build had Sylvie leaving the hotel at this point.
    // Her new stop is the meeting place for the sightseeing flight.
    Object.assign(guest, {
      x: 326.43,
      y: 133.44,
      z: 0.075,
      speed: 1.3,
      vx: -1.299,
      vy: -0.041,
      routeSize: 41,
      trip: { next: 9, stalled: 0, action: '', elapsed: 3.85, level: 0, wait: 0, duration: 0 },
    })
    delete guest.stops
  })
  assert.equal(loaded.time, 32)
  assert.equal(loaded.engine.fuel, 118)
  assert.deepEqual(loaded.day.jobs, f.day.jobs)
  assert.ok(loaded.pepper && loaded.dog)
  const sylvie = person(loaded, 'sylvie')
  assert.equal(sylvie.trip.period, 'pickup')
  assert.equal(gap(sylvie, person(f, 'sylvie')), 0)
  advance(loaded, 60)
  assert.equal(sylvie.trip.next, sylvie.trip.path.length)
})

test('every resident has a routine and every authored stop is connected to the same valley', () => {
  for (const profile of people)
    for (const part of Object.keys(periods)) {
      const p = story.cast[profile.id].routine?.[part]
      assert.ok(p?.length, profile.name + ' · ' + part)
      for (let n = 1; n <= story.days.length; n++) {
        const steps = story.days[n - 1].lives?.[profile.id]?.[part]?.steps
        assert.equal(itinerary(story, n, profile.id, part), steps ?? p)
      }
    }
  const home = stationPoint('cases')
  for (const id of Object.keys(stations)) {
    const p = stationPoint(id)
    if (p.lot) assert.ok(walkAt(p.lot)(p.level).clear(local(p.lot, p.x, p.y)), id)
    assert.deepEqual(commute(home, p).at(-1), p, id)
    assert.deepEqual(commute(p, home).at(-1), home, id)
  }
  // Cabin exits beyond the pump, the village, the hospital and the crown.
  for (const [x, y, z] of [
    [-14.5, 0, 0],
    [-82.91, 75.86, 0],
    [hospitalGarden.gate, hospitalGarden.back + 2, 0],
    [992.2, -99.79, 137.93],
  ])
    assert.equal(commute(trail(x, y, z), home).at(-1), home)
})

test('the editor rejects unknown addresses, actions, impossible waits and a self appointment', () => {
  const b = structuredClone(story)
  const steps = b.days[0].lives.doug.morning.steps
  const good = steps[0]
  for (const change of [
    { at: 'nowhere' },
    { motion: 'teleport' },
    { action: '' },
    { seconds: -1 },
    { meet: 'doug' },
    { meet: 'unknown' },
    { after: { mission: 'generator', when: 'paid' } },
    { after: { mission: 'relay', when: 'never' } },
  ]) {
    steps[0] = { ...good, ...change }
    assert.ok(validateStory(b).some((e) => e.timeline === 'doug' && e.period === 'morning'))
  }
})

test('moving a job to the radio preserves work tied to it, removing it clears the wait', () => {
  const plan = structuredClone(story.days[2])
  const stop = plan.lives.ray.afternoon.steps[0]
  schedule(plan, 'generator', 'delay')
  assert.deepEqual(stop.after, { mission: 'generator', when: 'paid' })
  takeOffDay(plan, 'generator')
  assert.equal(stop.after, undefined)
})

test('Leon services the real load before acceptance, clear of both vehicles parked overnight at the mill', () => {
  const morning = firstMorning()
  Object.assign(morning.aircraft, { x: 11, y: -70, yaw: Math.PI / 4 })
  morning.pickup = { x: 14, y: -84, z: 0, c: 1, s: 0, slope: 0, grade: 0 }
  const f = startDay({ ...morning, number: 3 })
  const load = f.stagedCargo,
    leon = person(f, 'leon')
  assert.equal(f.cargo, null)
  assert.ok(gap(load, f) > 5 && gap(load, f.truck) > 5)
  assert.ok(Math.abs(gap(load, leon) - 1.8) < 0.01)
  advance(f, 3)
  assert.equal(workingPose(leon, f.time).prop, 'ratchet')
  checkBoard(f.day, f.time)
  assert.ok(
    selectJob(
      f,
      f.day.jobs.findIndex((j) => j.id === 'generator'),
    ),
  )
  assert.equal(f.cargo, load)
  assert.equal(f.stagedCargo, null)
})

test('Ray only connects the generator once it gets to camp, whichever job the pilot finishes first', () => {
  for (const first of [0, 1]) {
    const { f, resume } = practice(3)
    const tour = f.day.jobs[0],
      power = f.day.jobs[1]
    checkBoard(f.day, f.time)
    const finish = (world, slot) => {
      const job = world.day.jobs[slot]
      selectJob(world, slot)
      settle(world.day, job, order(job).fare, world.time, order(job).title)
    }
    assert.equal(tour.id, 'tour')
    assert.equal(power.id, 'generator')
    advance(f, 60)
    finish(f, first)
    advance(f, 90)
    let active = f
    if (!first) {
      const worker = person(f, 'ray')
      assert.equal(worker.trip.deferred, true)
      assert.ok(gap(worker, stationPoint('lead')) < 0.05)
      active = resume()
      advance(active, 30)
      assert.equal(person(active, 'ray').trip.deferred, true)
      finish(active, 1)
      advance(active, 2)
      assert.equal(person(active, 'ray').trip.motion, 'work')
      advance(active, 65)
    }
    const ray = person(active, 'ray')
    assert.ok(gap(ray, stationPoint('messSink')) < 0.05)
    assert.equal(ray.trip.motion, 'repair')
  }
})

test('Nate waits for the right case at his post, even when a different fare starts the afternoon', () => {
  const f = day(9)
  const nate = person(f, 'nate')
  checkBoard(f.day, f.time)
  selectJob(f, 0)
  selectJob(f, 1)
  settle(f.day, f.day.jobs[0], 900, f.time, 'First fare')
  advance(f, 55)
  assert.equal(nate.trip.deferred, true)
  assert.equal(workingPose(nate, f.time).prop, undefined)
  selectJob(f, 2)
  settle(f.day, f.day.jobs[2], 900, f.time, 'Glasses delivered')
  advance(f, 2)
  assert.equal(workingPose(nate, f.time).prop, 'glasses')
})

test('a late customer keeps the shopkeeper at the till, then walks to the climbing gear', () => {
  const f = day(1)
  assert.ok(rehearseVisit(f, 'doug', 'morning'))
  const doug = person(f, 'doug'),
    martin = person(f, 'martin')
  const window = stationPoint('shopDoor')
  assert.ok(startConversation(f))
  assert.equal(f.conversation.id, 'doug')
  advance(f, 32)
  assert.equal(gap(doug, window), 0)
  assert.equal(martin.trip.company, 'waiting')
  converse(f, neutral(), true)
  let prev = { ...window },
    door = false,
    sale = false
  advance(f, 39, () => {
    assert.ok(gap(prev, doug) < 0.12, 'skipped the doorway')
    prev = { x: doug.x, y: doug.y, z: doug.z }
    door ||= !!doug.trip.door && !doug.trip.inside
    if (martin.trip.company === 'present') {
      assert.equal(doug.trip.inside, martin.trip.inside)
      assert.ok(gap(doug, stationPoint('customer')) < 0.05)
      sale = true
    }
  })
  assert.ok(door && sale)
  assert.ok(gap(doug, stationPoint('ropes')) < 0.05)
  assert.equal(workingPose(doug, f.time).prop, 'coil')
  assert.ok(gap(martin, stationPoint('parcel')) < 0.05)
})

test('the same person crosses the hotel stairs, goes out to the shops and returns upstairs', () => {
  const { f, resume } = practice(1)
  let walk = person(f, 'sylvie')
  const room = stationPoint('room11')
  assert.equal(gap(walk, room), 0)
  for (let i = 0; i < 60 * 55 && walk.trip.stairs === undefined; i++) advance(f, dt)
  assert.equal(walk.trip.stairs, 0)
  const loaded = resume()
  const original = walk
  walk = person(loaded, 'sylvie')
  assert.ok(gap(walk, original) < 0.001)
  const levels = new Set()
  advance(loaded, 185, () => {
    if (walk.trip.inside && walk.trip.wait) levels.add(walk.trip.level)
    if (!walk.trip.inside) levels.add('street')
  })
  assert.ok(levels.has('street') && levels.has(0) && levels.has(1))
  const desk = walk.trip.path.at(-1).chair
  assert.equal(gap(walk, { ...desk, z: room.z }), 0)
  assert.ok(gap(walk, room) < 1)
  assert.ok(workingPose(walk, loaded.time).hips < 0.6)
})

test('two people share a narrow farmhouse aisle and both reach work', () => {
  const f = day(2)
  const art = person(f, 'art'),
    willa = person(f, 'willa')
  let closest = Infinity
  advance(f, 130, () => {
    if (art.trip.inside?.id === 'farmhouse') closest = Math.min(closest, gap(art, willa))
  })
  assert.ok(closest > 0.61 && closest < 1)
  for (const a of [art, willa]) assert.equal(a.trip.next, a.trip.path.length)
})

test('two walkers take separate lines through the blind turn in the hotel', () => {
  for (const reverse of [false, true]) {
    const f = day(1)
    const a = person(f, 'val'),
      b = person(f, 'robin')
    f.staff = reverse ? [b, a] : [a, b]
    const lot = stationPoint('inn').lot
    const at = (x, y) => ({ x, y, lot, z: lot.z + 0.075, level: 0 })
    const turn = at(331.4, 133.6)
    const outA = at(331.46, 136.26),
      outB = at(325, 133.4)
    a.yaw = 0
    b.yaw = -Math.PI / 2
    takeWalk(a, [at(329.42, 133.6), turn, pause(outA, 'Arrived', Infinity, 0, 'rest')], 'morning', true)
    takeWalk(b, [at(331.4, 135.58), turn, pause(outB, 'Arrived', Infinity, 0, 'rest')], 'morning', true)
    let closest = Infinity
    advance(f, 10, () => {
      closest = Math.min(closest, gap(a, b))
    })
    assert.ok(closest > 0.5, `Closest approach was ${closest}`)
    assert.ok(gap(a, outA) < 0.1 && gap(b, outB) < 0.1)
  }
})

test('the waybill, bird guide and felling plan have separate places on a late morning in camp', () => {
  const f = day(4)
  const mel = person(f, 'mel'),
    ray = person(f, 'ray'),
    lou = person(f, 'lou')
  for (let i = 0; i < 7200; i++) updateStaff(f, 0.1)
  assert.equal(mel.trip.inside, ray.trip.inside)
  assert.equal(lou.trip.company, 'present')
  assert.ok(gap(mel, ray) > 0.85 && gap(lou, ray) > 0.85 && gap(lou, mel) > 0.85)
  assert.equal(gap(lou, stationPoint('messGuest')), 0)
  assert.equal(gap(mel, stationPoint('waybill')), 0)
  f.day.jobs[1].paid = true
  checkBoard(f.day, 720)
  advance(f, 55)
  assert.equal(mel.trip.next, mel.trip.path.length)
  assert.equal(mel.trip.inside, undefined)
  assert.equal(lou.trip.inside, undefined)
})

test('Sal completes a step on the hotel stairs before reporting for duty, even through a save', () => {
  const { f, resume } = practice(1)
  f.day.jobs[0].paid = true
  const sal = person(f, 'sal')
  const duty = pause(stationPoint('consult'), 'Getting ready', Infinity, 0, 'work')
  takeWalk(
    sal,
    walkBetween([
      pause(stationPoint('room12'), 'Checking out', 1, 0, 'list'),
      pause(stationPoint('inn'), 'Returning a key', 16, 0, 'serve'),
    ]),
    'afternoon',
    true,
  )
  for (let i = 0; i < 60 * 30 && sal.trip.stairs === undefined; i++) advance(f, dt)
  assert.equal(sal.trip.stairs, 0)
  advance(f, 1)
  reportForDuty(sal, duty)
  const loaded = resume(),
    doctor = person(loaded, 'sal')
  assert.equal(doctor.trip.recall.lot, duty.lot)
  let prev = sal
  for (let i = 0; doctor.trip.period !== 'care' && i < 60 * 9; i++) {
    advance(loaded, dt)
    assert.ok(gap(prev, doctor) < 0.1)
    prev = { ...doctor }
  }
  assert.equal(doctor.trip.period, 'care')
  assert.equal(doctor.trip.path.at(-1).lot, duty.lot)
})

test('a saved morning at the old switches resumes beside the Hydro porch', () => {
  const game = practice(1)
  game.f.time = 35
  const loaded = game.resume(state => {
    const ken = state.staff.find(a => a.id === 'ken')
    Object.assign(ken, stationPoint('hydro'), { routeSize: 3 })
    ken.trip.next = 3
  })
  const ken = person(loaded, 'ken')
  assert.ok(gap(ken, stationPoint('hydroPorch')) < 0.04)
  assert.equal(ken.trip.next, 1)
})

test('Ken takes the Hydro truck to the valves, with a reload inside the cab', () => {
  const { f, resume } = practice(1)
  assert.ok(rehearseVisit(f, 'ken', 'afternoon'))
  const truck = (world) => world.parking.cars.find((c) => c.id === 'hydro')
  const ken = person(f, 'ken')
  const car = truck(f)
  let boarded = false,
    exited = false,
    rolling = false
  let last = { ...ken }
  function inspect(world, worker) {
    const vehicle = truck(world),
      d = worker.trip.driving
    assert.ok(gap(last, worker) < 0.13, 'driver changed position abruptly')
    last = { x: worker.x, y: worker.y, z: worker.z }
    if (vehicle.speed) {
      assert.equal(d?.phase, 'road')
      assert.equal(worker.profile.car, vehicle.id)
      assert.ok(gap(worker, vehicle) < 0.5)
      rolling = true
    }
    if (d && cabDoor(cabClock(d), -1, d.phase === 'enter') > 0.94) {
      assert.equal(vehicle.speed, 0)
      if (d.phase === 'enter') boarded = true
      else exited = true
    }
  }
  advance(f, 10, () => inspect(f, ken))
  assert.ok(boarded && rolling && !exited)
  const loaded = resume(),
    same = person(loaded, 'ken')
  assert.equal(gap(car, truck(loaded)), 0)
  assert.equal(gap(same, ken), 0)
  assert.equal(loaded.parking.moved[0], truck(loaded))
  assert.equal(loaded.staff.filter((person) => person.profile.id === 'ken').length, 1)
  advance(loaded, 28, () => inspect(loaded, same))
  assert.ok(exited)
  assert.ok(gap(same, stationPoint('valves')) < 0.04)
  assert.ok(gap(car, truck(loaded)) > 15)
  assert.equal(truck(loaded).speed, 0)
  assert.equal(same.trip.driving, undefined)
})

test('a service truck still on the road at dusk uses its lamps until the driver parks', () => {
  const f = day(1)
  rehearseVisit(f, 'ken', 'afternoon')
  const ken = person(f, 'ken')
  const lamps = movingLights()
  const count = () => lamps.update(f, framing(f, 0, 1180, 740, false))
  advance(f, 10)
  assert.equal(count(), 0)
  f.day.dusk = f.time
  assert.equal(count(), 1)
  assert.equal(f.truck.headlights, false)
  advance(f, 20)
  assert.equal(ken.trip.driving, undefined)
  assert.equal(count(), 0)
})

test('a blocked vehicle yields to the pilot and a displaced one stays put while Ken walks', () => {
  for (const obstacle of ['brief', 'parked', 'moved']) {
    const f = day(1)
    rehearseVisit(f, 'ken', 'afternoon')
    const car = f.parking.cars.find((c) => c.id === 'hydro')
    if (obstacle === 'moved') {
      release(f, car)
      car.x -= 5
    }
    if (obstacle === 'brief') Object.assign(f.pilot, { x: -670, y: 64, z: 0 })
    if (obstacle === 'parked') Object.assign(f.truck, { x: -679, y: 63, c: -1, s: 0 })
    advance(f, 12)
    if (obstacle === 'brief') {
      for (let i = 0; i < 3 / dt && car.speed; i++) advance(f, dt)
      assert.ok(car.x < -662)
      assert.equal(car.speed, 0)
      assert.ok(gap(car, f.pilot) > 3)
      f.pilot.y += 5
    }
    // Ken walks back to the powerhouse after isolating the valves.
    let reached = false
    advance(f, 65, () => {
      if (gap(person(f, 'ken'), stationPoint('valves')) < 0.04) reached = true
    })
    assert.ok(reached, obstacle)
    if (obstacle === 'moved') assert.equal(car.x, -663)
    if (obstacle === 'parked') assert.ok(car.x > -675 && car.x < -669)
    if (obstacle === 'brief') assert.ok(car.y < 37)
  }
})

test('a call interrupts an activity at the accident site even before the pilot accepts', () => {
  const f = day(7)
  const joy = person(f, 'joy')
  checkBoard(f.day, 0)
  advance(f, 4)
  assert.equal(joy.injury, undefined)
  const here = { ...joy }
  updateRadio(f.day, 95)
  advance(f, dt)
  assert.equal(joy.injury.kind, 'arm')
  assert.equal(gap(here, joy), 0)
  advance(f, 1)
  assert.equal(joy.trip.motion, 'signal')
  assert.ok(selectJob(f, 2))
  assert.equal(gap(here, joy), 0)
})

test('an early rescue call cuts short a longer morning at the scene', () => {
  const morning = story.days[6].lives.joy.morning
  const original = morning.steps
  try {
    morning.steps = [
      { at: 'here', motion: 'photo', action: 'Photographing the view', seconds: 3 },
      { at: 'here', motion: 'read', action: 'Checking the map', seconds: 600 },
      ...original,
    ]
    const { f, resume } = practice(7)
    checkBoard(f.day, 0)
    advance(f, 2)
    assert.equal(person(f, 'joy').trip.motion, 'photo')
    advance(f, 10)
    const joy = person(f, 'joy'),
      here = { ...joy }
    assert.equal(joy.trip.motion, 'read')
    updateRadio(f.day, 95)
    advance(f, 0.22)
    assert.equal(joy.injury.kind, 'arm')
    const loaded = resume()
    advance(loaded, 1)
    const same = person(loaded, 'joy')
    assert.equal(same.trip.motion, 'signal')
    assert.equal(gap(here, same), 0)
  } finally {
    morning.steps = original
  }
})

test('radio passengers work until the call, then walk to the meeting without a jump on acceptance', () => {
  const { f, resume } = practice(1)
  const bo = person(f, 'bo')
  advance(f, 86)
  assert.equal(gap(bo, stationPoint('hydroTruck')), 0)
  assert.equal(bo.trip.motion, 'kneel')
  const job = f.day.jobs[0]
  checkBoard(f.day, f.time)
  selectJob(f, 0)
  settle(f.day, job, order(job).fare, f.time, order(job).title)
  assert.equal(f.day.jobs[1].offer, 'radio')
  advance(f, 3)
  assert.ok(bo.speed > 0)
  const here = { ...bo }
  selectJob(f, 1)
  assert.equal(gap(bo, here), 0)
  const loaded = resume()
  const same = person(loaded, 'bo')
  assert.equal(gap(same, bo), 0)
  advance(loaded, 40)
  assert.equal(same.trip.next, same.trip.path.length)
  assert.equal(same.trip.action, order(f.day.jobs[1]).plan)
  assert.equal(same.trip.period, 'pickup')
})

test('after the fare Nate goes around the skids and climbs the lookout ladder, including on reload', () => {
  const { f, resume } = practice(6)
  const site = jobSites().find((s) => s.name === 'Fire lookout')
  const nate = person(f, 'nate')
  Object.assign(f, { x: site.x, y: site.y, z: site.z, yaw: -Math.PI / 2 })
  checkBoard(f.day, 0)
  selectJob(f, 0)
  Object.assign(nate, { x: site.x + 4.1, y: site.y, z: site.z, trip: undefined })
  f.day.jobs[0].aboard = true
  checkJobs(f)
  assert.equal(nate.trip.period, 'arrival')
  for (let i = 0; i < 60 * 50 && !(nate.trip.climbing > 3); i++) advance(f, dt)
  assert.ok(nate.z > site.z + 2 && nate.z < site.z + 5)
  const loaded = resume(),
    walker = person(loaded, 'nate')
  assert.equal(gap(walker, nate), 0)
  assert.equal(walker.trip.climbing, nate.trip.climbing)
  assert.ok(workingPose(walker, loaded.time).hand)
  advance(loaded, 15)
  assert.ok(gap(walker, stationPoint('watchDeck')) < 0.01)
  assert.equal(workingPose(walker, loaded.time).prop, 'glasses')
  advance(loaded, 30)
  assert.ok(gap(walker, stationPoint('watchRadio')) < 0.01)
  assert.equal(walker.trip.motion, 'radio')
})

test('Doug spends the night one pitch below the crown and finishes the climb before pickup', () => {
  const { f, resume } = practice(3)
  assert.ok(rehearseVisit(f, 'doug', 'afternoon'))
  const doug = person(f, 'doug')
  advance(f, 13)
  assert.ok(doug.z > 8 && doug.z < 15)
  assert.ok(workingPose(doug, f.time).hand)
  const loaded = resume(),
    same = person(loaded, 'doug')
  assert.equal(gap(same, doug), 0)
  advance(f, 1)
  advance(loaded, 1)
  assert.ok(gap(same, doug) < 0.001, 'grips changed on reload')
  advance(loaded, 17)
  assert.ok(gap(same, stationPoint('ledge')) < 0.01)
  const climbed = new Set()
  let previous = { ...same }
  advance(loaded, 165, () => {
    assert.ok(gap(previous, same) < 0.21, 'jumped to another shelf')
    previous = { x: same.x, y: same.y, z: same.z }
    if (same.trip.climbing) climbed.add(same.trip.path[same.trip.next - 1].climb)
  })
  assert.deepEqual([...climbed], [2, 3, 4, 5, 6])
  loaded.day.dusk = loaded.time
  advance(loaded, 30)
  assert.equal(same.trip.motion, 'camp')
  assert.ok(gap(same, stationPoint('highCamp')) < 0.01)
  const next = day(4),
    climber = person(next, 'doug')
  assert.ok(gap(climber, same) < 0.01)
  advance(next, 17)
  assert.ok(climber.z > 122 && climber.z < 138)
  assert.equal(climber.trip.path[climber.trip.next - 1].climb, 7)
  advance(next, 36)
  assert.equal(climber.trip.next, climber.trip.path.length)
  assert.equal(climber.trip.action, order(next.day.jobs[0]).plan)
})

test('Miho finishes her call and joins Ken at the opposite chair, including after a reload', () => {
  const { f, resume } = practice(1)
  assert.ok(rehearseVisit(f, 'miho', 'evening'))
  const miho = person(f, 'miho')
  assert.equal(miho.trip.motion, 'work')
  advance(f, 24)
  assert.equal(miho.trip.company, 'present')
  const loaded = resume()
  advance(loaded, 1)
  const pair = ['ken', 'miho'].map((id) => person(loaded, id))
  for (const a of pair) {
    const chair = a.trip.path.at(-1).chair
    assert.equal(a.trip.motion, 'eat')
    assert.ok(workingPose(a, loaded.time).hips < 0.6)
    assert.ok(gap(a, { ...chair, z: a.z }) < 0.01)
  }
  assert.ok(gap(...pair) > 1.4 && gap(...pair) < 1.9)
})

test('Evie has to meet Stanley in person for his paw print', () => {
  const { f, resume } = practice(11)
  assert.ok(rehearseVisit(f, 'evie', 'afternoon'))
  const evie = person(f, 'evie')
  advance(f, 22)
  assert.equal(evie.trip.motion, 'paw')
  assert.ok(gap(evie, f.dog) < 1.15 && f.dog.paw > 0.92)
  assert.ok(workingPose(evie, f.time).hand(1)[2] < 0.39)
  const g = resume()
  assert.equal(g.dog.paw, f.dog.paw)
  advance(g, 20)
  assert.equal(g.dog.paw, 0)
  assert.equal(person(g, 'evie').trip.action, 'Recording a paw print')
})

test('a real visit reaches the intended person on both sides of the hospital counter and upstairs', () => {
  for (const [number, id, part] of [
    [1, 'kit', 'morning'],
    [8, 'sal', 'evening'],
    [2, 'sal', 'afternoon'],
    [12, 'sylvie', 'evening'],
  ]) {
    const f = day(number)
    assert.ok(rehearseVisit(f, id, part))
    assert.equal(nearbyPerson(f)?.profile.id, id)
    const a = person(f, id)
    if (id === 'sylvie') {
      assert.equal(a.trip.motion, 'cot')
      assert.equal(workingPose(a, f.time).prop, 'letter')
    }
  }
})
