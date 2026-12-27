import assert from 'node:assert/strict'
import test from 'node:test'
import { instrumentScale } from '../src/games/chopperValley/instrumentScale.ts'
import { finderAngle, finderPlace } from '../src/games/chopperValley/wayFinder.ts'
import { practiceSession, summerSession } from '../src/games/chopperValley/autosave.ts'
import { arrivalMorning, startDay, stepDay } from '../src/games/chopperValley/workingDay.ts'
import { behind, framing, nextZoom } from '../src/games/chopperValley/view.ts'
import { instruments } from '../src/games/chopperValley/hud.ts'
import { jobSites, waypoint } from '../src/games/chopperValley/jobs.ts'
import { roadDirections } from '../src/games/chopperValley/roadDirections.ts'
import { roadStops } from '../src/games/chopperValley/roadStops.ts'
import { track } from '../src/games/chopperValley/roadSurvey.ts'
import { yard } from '../src/games/chopperValley/home.ts'
import { dt, neutral } from '../src/games/chopperValley/flight.ts'
import { worldPoint } from '../src/games/chopperValley/buildings/axes.ts'
import { mainStreet, riverside } from '../src/games/chopperValley/district.ts'
import { landing, walkAt } from '../src/games/chopperValley/buildings/walking.ts'
import { sill } from '../src/games/chopperValley/errands.ts'
import { treatmentCot } from '../src/games/chopperValley/admission.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { walkingDirections } from '../src/games/chopperValley/walkingDirections.ts'
import { steerToward } from './helpers/chopper-valley-pilot.mjs'

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const angle = a => Math.atan2(Math.sin(a), Math.cos(a))

test('the Riverside chevron measures horizontal deflection even in a shallow forward view', () => {
  const f = practiceSession('arm').flight
  const pads = jobSites(), index = pads.findIndex(s => s.name === 'Riverside')
  for (const yaw of [-Math.PI / 2, 0, 2.1]) for (const side of [-50, 50]) {
    const x = pads[index].x - 500 * Math.cos(yaw) + side * Math.sin(yaw)
    const y = pads[index].y - 500 * Math.sin(yaw) - side * Math.cos(yaw)
    Object.assign(f, { x, y, yaw, z: 72, grounded: false })
    Object.assign(f.pilot, { mode: 'seated', focus: 0, x, y, yaw })
    f.rooms.resume(f, 0)
    const view = framing(f, nextZoom(f, 0, 5), 1280, 800, false, false, behind(yaw))
    const expected = Math.atan2(side, 500)
    assert.ok(Math.abs(angle(finderAngle(behind(yaw), pads[index].x - x, pads[index].y - y) + Math.PI / 2) - expected) < 1e-8)
    let arrow = false, turn
    const canvas = new Proxy({
      measureText(text) { return { width: text.length * 7 } },
      translate(x, y) { arrow = x === -73 && y === 0 },
      rotate(a) { if (arrow) turn = angle(a + Math.PI / 2); arrow = false },
    }, { get: (c, k) => c[k] ?? (() => {}) })
    instruments(canvas, f, view, 0, '', index, false, undefined, false, { chart() {}, boundary: 1500, pads })
    assert.ok(Math.abs(turn - expected) < 1e-8, 'turn ' + turn + ' should be ' + expected)
  }
})

test('a road cue follows the route, switches jobs and recovers after a missed turn', () => {
  const car = { x: track(42) + 1.6, y: 42, speed: 15, c: 0, s: -1 }
  const riverside = roadDirections(car, roadStops.Riverside)
  assert.match(riverside.cue, /^Left in \d+ m$/)
  assert.ok(riverside.aim.y < 30 && riverside.aim.x > 23)
  assert.match(roadDirections(car, roadStops['Town green']).cue, /^Right in /)
  assert.equal(roadDirections(car, yard).cue, 'Turn around')
  Object.assign(car, { x: track(-10), y: -10 })
  assert.equal(roadDirections(car, roadStops.Riverside).cue, 'Turn around')
  car.s = 1
  assert.match(roadDirections(car, roadStops.Riverside).cue, /^Right in /)
  Object.assign(car, roadStops.Riverside)
  assert.equal(roadDirections(car, roadStops.Riverside), undefined)
})

test('following the road arrow from the tunnel clears the hospital divider and reaches Dispatch', () => {
  let data = JSON.stringify({ morning: arrivalMorning(7) })
  const session = summerSession({ getItem: () => data, setItem: (_, value) => { data = value } })
  const d = session.flight.truck, stop = roadStops.Riverside
  const cues = new Set()
  for (let i = 0; i < 70 / dt && distance(d, stop) > 6; i++) {
    const route = roadDirections(d, stop)
    if (route?.cue) cues.add(route.cue.split(' ')[0])
    const pace = distance(d, stop) < 35 ? 5 : route?.cue ? 8 : 15
    session.tick({ ...neutral(), walk: steerToward(d, route?.aim ?? stop, pace) }, 0)
    if (d.y > 70) assert.ok(Math.abs(d.x - track(d.y)) < 3)
  }
  assert.deepEqual([...cues], ['Left', 'Turn'])
  assert.ok(distance(d, stop) <= 6)
})

test('walking the wayfinder with Lucia leads through the lobby to Treatment and back out the door', () => {
  const session = practiceSession('arm')
  const f = session.flight, p = f.pilot
  const job = f.day.jobs.find(j => j.rescue)
  const [person] = f.staff.splice(f.staff.findIndex(a => a.profile.id === job.rescue.id), 1)
  person.trip = undefined
  job.rescue.stage = 'escort'
  job.aboard = true
  f.carry = { person }
  const lot = riverside.surgery.lot
  Object.assign(f, { x: 0, y: 0, z: 0 })
  Object.assign(p, { ...worldPoint(lot, .77, 8), z: 0, yaw: lot.turn - Math.PI / 2 })
  f.rooms.resume(f, 0)
  stand(p, true)
  const labels = new Set()
  for (let i = 0; i < 14 / dt && distance(p, treatmentCot) > 2.5; i++) {
    const destination = waypoint(f)
    labels.add(destination.label)
    const { aim } = walkingDirections(f, destination)
    const k = .47 / Math.max(.2, distance(p, aim))
    session.tick({ ...neutral(), walk: { x: (aim.x - p.x) * k, y: (aim.y - p.y) * k } }, 0)
  }
  assert.deepEqual([...labels], ['Hospital', 'Treatment'])
  assert.equal(f.rooms.name, 'Treatment')
  assert.ok(distance(p, treatmentCot) <= 2.5)
  const back = walkingDirections(f, { x: 5, y: 5, z: 0 })
  assert.ok(back.aim.x < p.x && Math.abs(p.y - back.aim.y) < 1, 'leave the room through its side door')
})

test('the walking arrow takes Jason up and down the hotel stairs without turning back mid-flight', () => {
  const lot = mainStreet.hotel.lot
  for (const dir of [1, -1]) {
    const f = startDay(), p = f.pilot, level = Number(dir < 0)
    f.time = 10
    const { floor } = walkAt(lot)(level)
    function end(side) {
      const { x, y } = landing(floor, side)
      return { ...worldPoint(lot, x, y), z: lot.z + sill + (side < 0 ? floor.height : 0) }
    }
    Object.assign(p, end(dir), { mode: 'walking' })
    f.rooms.resume(f, level)
    stand(p)
    const goal = end(-dir)
    for (let i = 0; i < 300 && distance(p, goal) > .25; i++) {
      const { aim, cue } = walkingDirections(f, goal)
      if (f.rooms.level === level) assert.equal(cue, dir > 0 ? 'Upstairs' : 'Downstairs')
      const k = .55 / Math.max(.2, distance(aim, p))
      stepDay(f, { ...neutral(), walk: { x: (aim.x - p.x) * k, y: (aim.y - p.y) * k } }, 0)
    }
    assert.ok(distance(p, goal) < .26)
    assert.equal(f.rooms.level, 1 - level)
  }
})

test('the way finder keeps one place on foot, at the wheel and in the air', () => {
  for (const [w, h] of [[985, 600], [1280, 768], [1920, 1080]])
    assert.deepEqual(finderPlace(w, h, true), finderPlace(w, h, false))
})

test('the way finder clears the flight instruments and the window edge at every size', () => {
  for (const w of [600, 760, 850, 985, 1280, 1920]) for (const h of [480, 510, 600, 900]) for (const flying of [false, true]) {
    const { x, y, half } = finderPlace(w, h, flying)
    assert.ok(x + 98 < w && x > w / 2 && y + half < h && y > h / 2)
    const size = instrumentScale(w, h)
    if (flying) assert.ok(x - 98 > w / 2 + 271 * size || y + half < h - 90 * size, w + ' by ' + h)
  }
})
