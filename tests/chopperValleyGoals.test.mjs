import test from 'node:test'
import assert from 'node:assert/strict'
import { airport } from '../src/games/chopperValley/airport.ts'
import { practiceSession } from '../src/games/chopperValley/autosave.ts'
import { collection, filterBench } from '../src/games/chopperValley/consignments.ts'
import { local } from '../src/games/chopperValley/buildings/axes.ts'
import { walkAt } from '../src/games/chopperValley/buildings/walking.ts'
import { missionFocus } from '../src/games/chopperValley/goalOutline.ts'
import { goalPainter } from '../src/games/chopperValley/goals.ts'
import { helicopter, LiveMesh, Mesh } from '../src/games/chopperValley/geometry.ts'
import { firstBooking, jobGoal, jobSite, jobSites, order, selectJob, waypoint } from '../src/games/chopperValley/jobs.ts'
import { liftedAt } from '../src/games/chopperValley/supplies.ts'
import { bagModel } from '../src/games/chopperValley/medicalBag.ts'
import { cottageRooms } from '../src/games/chopperValley/lakeBuildings.ts'
import { lastSeen } from '../src/games/chopperValley/rescue.ts'
import { schoolSession } from '../src/games/chopperValley/training.ts'
import { framing } from '../src/games/chopperValley/view.ts'
import { boardGoal, firstMorning, startDay, stepDay } from '../src/games/chopperValley/workingDay.ts'
import { neutral } from '../src/games/chopperValley/flight.ts'

const tracked = f => jobGoal(f, jobSites()[jobSite(f)])

test('the course ring sits on the deck or at the crossing floor, outside the solid and shadow passes', () => {
  const paint = goalPainter()
  for (const current of ['check', 'circuit']) {
    const school = schoolSession(airport, 0, { getItem: () => JSON.stringify({ completed: [], current, leg: 0 }) })
    const f = school.flight
    const goal = school.target()
    const { x, y, z } = goal.site
    Object.assign(f, { x, y: y + 7, z: z + 15, grounded: false })
    const view = framing(f, 0, 960, 600, false, false, 0)
    const cue = paint(goal, view, 0)
    assert.ok(cue.length > 0 && cue.length % 15 === 0)
    assert.equal(paint(goal, view, 1), cue, 'the pulse never moves the boundary')
    const top = z + (goal.floor ?? 0)
    const rim = []
    for (let i = 0; i < cue.length; i += 5) {
      const distance = Math.hypot(cue[i] - x, cue[i + 1] - y)
      assert.ok(distance > goal.radius * 0.6, 'keep the centre clear')
      if (Math.abs(distance - goal.radius) < 0.001) rim.push(cue[i + 2])
    }
    assert.ok(rim.length && Math.abs(Math.max(...rim) - top) < 0.05)
    if (goal.floor) assert.ok(Math.min(...rim) < top - 1, 'an airborne ring has depth at a shallow viewing angle')
    const stream = new LiveMesh()
    helicopter(f, 0, view, stream)
    const lengths = [stream.solidLength, stream.shadowLength, stream.length]
    helicopter(f, 0, view, stream, 1, false, false, cue)
    assert.deepEqual([stream.solidLength, stream.shadowLength, stream.length - cue.length], lengths)
  }
})

test('the North bank landing marker follows the ground and narrows around both ends of each dash', () => {
  const f = practiceSession('cliff').flight
  f.pilot.mode = 'seated'
  f.pilot.focus = 0
  const goal = tracked(f)
  const { x, y, z } = goal.site
  Object.assign(f, { x, y: y + 15, z: z + 12, grounded: false })
  const view = framing(f, 0, 960, 600, false, false, 0)
  const cue = goalPainter()(goal, view, 0)
  const span = (2 * Math.PI) / 12
  const dashes = Array.from({ length: 12 }, () => [])
  for (let i = 0; i < cue.length; i += 5) {
    const height = cue[i + 2] - f.ground(cue[i], cue[i + 1])
    assert.ok(height > 0 && height < 0.1)
    const dx = cue[i] - x, dy = cue[i + 1] - y
    const angle = Math.atan2(dy, dx) + Math.PI
    dashes[Math.floor(angle / span)].push({ angle: angle % span, radius: Math.hypot(dx, dy) })
  }
  for (const dash of dashes) {
    const radii = dash.map(p => p.radius)
    const width = Math.max(...radii) - Math.min(...radii)
    assert.ok(width > goal.radius * 0.1)
    for (const offset of [p => p.angle, p => span - p.angle]) {
      const gap = Math.min(...dash.map(offset))
      assert.ok(gap > 0.02 && gap < 0.08)
      const tip = dash.filter(p => offset(p) < gap + 0.001).map(p => p.radius)
      assert.ok(Math.max(...tip) - Math.min(...tip) < width / 2)
    }
  }
})

test('a sling flight outlines the generator until hooked, then marks a rectangular spot for the skid frame', () => {
  const f = practiceSession('tether').flight
  f.cargo.x += 8
  const pickup = tracked(f)
  assert.equal(pickup.site.x, f.cargo.x)
  assert.equal(pickup.subject, f.cargo)
  assert.equal(pickup.radius, 0)
  f.pilot.mode = 'walking'
  Object.assign(f.pilot, { x: f.cargo.x, y: f.cargo.y, z: f.cargo.z })
  assert.equal(tracked(f).subject, f.cargo)
  f.pilot.rappel = {}
  assert.equal(tracked(f).subject, f.cargo)
  f.cargo.line = {}
  assert.equal(tracked(f), undefined)
  f.pilot.mode = 'seated'
  assert.deepEqual(tracked(f), { site: f.cargo.to, radius: 0, drop: { parcel: 'generator', yaw: 0 } })
  f.day.jobs[f.day.selected].paid = true
  assert.equal(tracked(f), undefined)
})

test('the tour uses the observation volume only while the guest has a sight left to see', () => {
  const f = startDay({ ...firstMorning(), number: 3 })
  assert.equal(tracked(f), undefined)
  selectJob(f, 0)
  f.pilot.mode = 'seated'
  const job = f.day.jobs[f.day.selected]
  const task = order(job)
  assert.equal(tracked(f).site.name, task.from)
  f.rider = { person: f.staff.find(a => a.profile.id === task.client), mode: 'riding' }
  for (const name of task.sights) {
    const mark = tracked(f)
    assert.equal(mark.site.name, name)
    assert.equal(mark.radius, 85)
    assert.equal(mark.floor, 18)
    assert.equal(mark.flyover, true)
    job.visits++
  }
  assert.equal(tracked(f).site.name, task.to)
  assert.equal(tracked(f).floor, undefined)
  f.day.dusk = f.time
  assert.equal(tracked(f), undefined)
})

test('the tracked parcel leads to the front door, then the bench, then the delivery area', () => {
  const f = startDay()
  assert.equal(tracked(f), undefined)
  selectJob(f, 0)
  const cabin = tracked(f)
  assert.equal(cabin.door, f.rooms.showing.lot)
  assert.ok(cabin.site.y < f.pilot.y, 'leave toward Dispatch')
  f.rooms = cottageRooms()
  const spot = collection('relay')
  assert.equal(tracked(f).site.x, spot.entrance.x)
  assert.equal(tracked(f).door, spot.entrance.door)
  Object.assign(f.pilot, { x: spot.x, y: spot.y - 0.7, z: spot.z })
  f.rooms.resume(f, 0)
  assert.equal(tracked(f).site.x, spot.x)
  assert.equal(tracked(f).subject, f.kit)
  f.kit.transfer = { action: 'pick', time: liftedAt - 0.01 }
  assert.equal(tracked(f).subject, f.kit)
  f.kit.transfer.time = liftedAt
  assert.equal(tracked(f), undefined)
  f.kit.transfer = null
  f.kit.place = 'hands'
  const exit = tracked(f)
  assert.equal(exit.door, spot.entrance.door)
  assert.ok(exit.exit.y > 0)
  const paint = goalPainter()
  const view = framing(f, 0, 960, 600, false, false, 0)
  const frame = paint(exit, view, 0)
  assert.ok(frame.length)
  for (let i = 0; i < frame.length; i += 5) {
    assert.ok(frame[i + 1] <= exit.site.y + .23)
    assert.ok(frame[i + 2] < .9)
  }
  f.rooms = cottageRooms()
  for (const [at, label] of [[f, 'Heli'], [f.truck, 'SUV']]) {
    Object.assign(f.pilot, { x: at.x, y: at.y, z: 0 })
    assert.equal(waypoint(f).label, label)
    assert.ok(waypoint(f).vehicle)
    assert.equal(tracked(f).vehicles, 'both')
    assert.equal(paint(tracked(f), view, 0), undefined)
  }
  f.kit.place = 'aboard'
  assert.equal(tracked(f).vehicles, 'helicopter')
  f.kit.place = 'truck'
  assert.equal(tracked(f).vehicles, 'truck')
  Object.assign(f, { x: -677, y: 54, yaw: 0 })
  f.kit.place = 'aboard'
  for (const side of [-1, 1]) {
    Object.assign(f.pilot, { x: f.x, y: f.y + side * 2, z: f.z })
    assert.equal(tracked(f).subject, side > 0 ? f.sliders.right : f.sliders.left)
  }
  f.kit.place = 'truck'
  Object.assign(f.truck, { x: -658, y: 60 })
  assert.equal(tracked(f).subject, f.kit)
  assert.ok(!waypoint(f).vehicle)
  f.kit.place = 'hands'
  Object.assign(f.pilot, { x: -658, y: 60, z: 0 })
  assert.equal(tracked(f).radius, 0)
  assert.equal(tracked(f).drop.parcel, 'relay')
  f.kit.transfer = { action: 'put' }
  assert.equal(tracked(f), undefined)
})

test('a forest search can mark the pack but never turns a whistle bearing into a visible target', () => {
  const f = practiceSession('forest').flight
  assert.equal(tracked(f).site.x, lastSeen.x)
  assert.equal(tracked(f).subject, lastSeen)
  Object.assign(f.pilot, lastSeen)
  assert.equal(tracked(f), undefined)
  Object.assign(f.day.jobs[f.day.selected].rescue, { answer: f.time, bearing: 0.4 })
  assert.equal(tracked(f), undefined)
})

test('the cabin chart table, dispatch board and bed point to their own baked furniture', () => {
  const f = startDay()
  f.time = 4
  for (const [item, x, y] of [['charts', -26, 25], ['board', -18.4, 5.7], ['bed', -26, 25]]) {
    if (item === 'bed') f.day.dusk = f.time
    Object.assign(f.pilot, { x, y, z: 0.075 })
    f.rooms = cottageRooms()
    f.rooms.resume(f, 0)
    const mark = boardGoal(f)
    assert.equal(mark.subject.item, item)
    assert.ok(f.rooms.showing.mesh.parts.some(p => p.key === mark.subject && p.end > p.first))
  }
})

test('only the pedestrian entrance glows, including on the rotated freight depot and double shop doors', () => {
  const paint = goalPainter()
  for (const id of ['relay', 'filters', 'bolts']) {
    const f = startDay({ ...firstMorning(), number: firstBooking(id) })
    selectJob(f, f.day.jobs.findIndex(j => j.id === id))
    f.rooms = cottageRooms()
    const pickup = collection(id)
    Object.assign(f.pilot, { x: pickup.entrance.x, y: pickup.entrance.y, z: pickup.entrance.z })
    const goal = tracked(f)
    const lot = goal.door
    const floor = walkAt(lot)(0).floor
    const main = floor.doors.find(d => d.outside && d.x === floor.entry.x && d.y > 0)
    Object.assign(f.pilot, goal.site)
    const v = framing(f, 0, 960, 600, false, false, 0)
    const cue = paint(goal, v, 0)
    assert.equal(paint(goal, v, 0.5), cue)
    assert.ok(cue.length > 0)
    for (let i = 0; i < cue.length; i += 5) {
      const p = local(lot, cue[i], cue[i + 1])
      assert.ok(Math.abs(p.x - main.x) < main.width / 2 + 0.04)
      assert.ok(p.y > main.y && p.y < main.y + 0.3)
    }
  }
})

test('SUV deliveries carry the name on the job, then name the building and keep the same porch rectangle', () => {
  for (const id of ['relay', 'shears', 'filters']) {
    const f = startDay({ ...firstMorning(), number: firstBooking(id) })
    selectJob(f, f.day.jobs.findIndex(j => j.id === id))
    f.rooms = cottageRooms()
    const { porch, bench, parcel, to } = order(f.day.jobs[f.day.selected])
    f.kit.place = 'truck'
    Object.assign(f.pilot, { x: f.truck.x, y: f.truck.y, z: f.truck.z })
    assert.equal(tracked(f).vehicles, 'truck')
    assert.equal(waypoint(f).label, to)
    f.pilot.mode = 'driving'
    const address = tracked(f)
    assert.equal(address.site.label, to)
    assert.equal(address.door, bench ? porch.lot : undefined)
    if (!bench) assert.equal(address.drop.parcel, parcel)
    Object.assign(f.truck, { x: porch.x, y: porch.y + porch.d / 2 + 9 })
    assert.equal(waypoint(f).label, porch.name)
    Object.assign(f.pilot, { x: f.truck.x, y: f.truck.y, mode: 'walking' })
    assert.equal(tracked(f).subject, f.kit)
    f.kit.place = 'hands'
    assert.deepEqual(tracked(f), { ...address, site: { ...address.site, label: porch.name } })
  }
})

test('delivery frames follow each parcel, sit just above the surface and keep their centres empty', () => {
  const paint = goalPainter()
  for (const id of ['relay', 'filters', 'bolts', 'shears']) {
    const f = startDay({ ...firstMorning(), number: firstBooking(id) })
    selectJob(f, f.day.jobs.findIndex(j => j.id === id))
    const task = order(f.day.jobs[f.day.selected])
    const b = task.bench ? filterBench() : task.drop ?? { x: task.porch.x, y: task.porch.y + task.porch.d / 2, z: task.porch.lot.z }
    f.kit.place = 'hands'
    Object.assign(f.pilot, { x: b.x, y: b.y + (task.bench ? -1 : 1), z: b.z })
    f.rooms.resume(f, 0)
    const goal = tracked(f)
    const { parcel, yaw } = goal.drop
    assert.equal(parcel, task.parcel)
    const data = bagModel(Mesh, parcel).data
    const extent = k => Math.max(...data.filter((_, i) => i % 5 === k).map(Math.abs))
    const a = extent(0), d = extent(1)
    const v = framing(f, 0, 960, 600, false, false, 0)
    const cue = paint(goal, v, 0)
    assert.ok(cue.length > 0)
    for (let i = 0; i < cue.length; i += 5) {
      const x = cue[i] - goal.site.x, y = cue[i + 1] - goal.site.y
      const u = Math.abs(x * Math.cos(yaw) + y * Math.sin(yaw)) - a
      const w = Math.abs(y * Math.cos(yaw) - x * Math.sin(yaw)) - d
      const lift = cue[i + 2] - goal.site.z - (b.shelf ?? 0)
      assert.ok(u > 0.05 && u < 0.11 && w > 0.05 && w < 0.11)
      assert.ok(lift > 0 && lift < 0.06)
    }
  }
})

test('tour gates mark the altitude without drawing a bar across the aircraft on approach', () => {
  const f = practiceSession('ridge').flight
  const goal = tracked(f)
  const { site, radius, floor } = goal
  const view = framing(f, 0, 1024, 660, false, false, 0)
  const gates = goalPainter()(goal, view, 0)
  assert.ok(gates?.length)
  const sides = new Set()
  for (let i = 0; i < gates.length; i += 15) {
    const dx = gates[i] - site.x, dy = gates[i + 1] - site.y
    const horizontal = Math.abs(dx) > Math.abs(dy)
    const along = horizontal ? dx : dy
    const sign = Math.sign(horizontal ? dy : dx)
    sides.add([horizontal, Math.sign(along), sign].join())
    for (const j of [i, i + 5, i + 10]) {
      assert.ok(Math.abs(Math.abs(horizontal ? gates[j] - site.x : gates[j + 1] - site.y) - radius) < 1)
      assert.ok(sign * (horizontal ? gates[j + 1] - site.y : gates[j] - site.x) > 6)
      assert.ok(Math.abs(gates[j + 2] - site.z - floor) < 2)
    }
  }
  assert.equal(sides.size, 8)
})

test('a shared pad or flyover changes colour on a focus switch without moving its edges', () => {
  const paint = goalPainter()
  const f = practiceSession('pickup').flight
  const view = framing(f, 0, 960, 600, false, false, 0)
  const { x, y, z } = f.pilot
  for (const flyover of [false, true]) {
    const goal = { site: { x, y, z }, radius: 6, flyover }
    const a = paint({ ...goal, slot: 'A' }, view, 0)
    const b = paint({ ...goal, slot: 'B' }, view, 0)
    assert.ok(a.length && b.length === a.length)
    assert.equal(paint({ ...goal, slot: 'B' }, view, 1), b)
    let changes = 0
    for (let i = 0; i < a.length; i++) {
      if (a[i] === b[i]) continue
      assert.equal(i % 5, 3)
      changes++
    }
    assert.ok(changes > 0)
  }
})

test('a passenger outline eases away on the first keyboard or controller interaction', () => {
  for (const action of [{action: true}, {interact: true}]) {
    const f = practiceSession('pickup').flight
    const focus = missionFocus()
    const person = tracked(f).subject
    assert.equal(person.profile.id, 'doug')
    assert.equal(focus(f, { ...tracked(f), slot: 'B' }).opacity, 1)
    stepDay(f, { ...neutral(), ...action }, 0)
    assert.equal(f.rider?.person, person)
    assert.equal(f.conversation, undefined)
    assert.equal(tracked(f), undefined)
    const first = focus(f, tracked(f))
    assert.ok(first.opacity < 1 && first.opacity > 0.8)
    for (let i = 0; i < 5; i++) stepDay(f, neutral(), 0)
    const middle = focus(f, tracked(f))
    assert.equal(middle.subject, person)
    assert.equal(middle.slot, 'B')
    assert.ok(middle.opacity > 0 && middle.opacity < first.opacity)
    for (let i = 0; i < 7; i++) stepDay(f, neutral(), 0)
    assert.equal(focus(f, tracked(f)), undefined)
  }
})

test('the Hydro porch accepts the relay at the mark and a step closer as the door swings inward', () => {
  for (const offset of [.55, .25]) for (const input of [{ action: true }, { interact: true }]) {
    const f = startDay()
    f.time = 6
    selectJob(f, 0)
    f.kit.place = 'hands'
    f.kit.shelf = 0
    f.rooms = cottageRooms()
    Object.assign(f.pilot, { x: -658, y: 59, z: 0, yaw: -Math.PI / 2 })
    f.rooms.resume(f, 0)
    const target = tracked(f).site
    let opened = false
    const tick = controls => {
      stepDay(f, { ...neutral(), ...controls }, 0)
      if (f.rooms.open) {
        opened = true
        const site = f.rooms.openings.get(order(f.day.jobs[0]).porch.lot)
        assert.ok([...site.leaves.values()].some(amount => amount < 0))
      }
    }
    for (let i = 0; i < 100 && f.pilot.y > target.y + offset; i++) tick({ walk: { x: 0, y: -.3 } })
    for (let i = 0; i < 20; i++) tick()
    tick(input)
    for (let i = 0; i < 100; i++) tick()
    assert.equal(opened, offset === .25)
    assert.ok(f.kit.delivered)
    assert.ok(Math.hypot(f.kit.x - target.x, f.kit.y - target.y) < (opened ? .4 : .18))
  }
})
