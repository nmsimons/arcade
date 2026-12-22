import test from 'node:test'
import assert from 'node:assert/strict'
import { airport } from '../src/games/chopperValley/airport.ts'
import { practiceSession } from '../src/games/chopperValley/autosave.ts'
import { collection } from '../src/games/chopperValley/consignments.ts'
import { goalPainter } from '../src/games/chopperValley/goals.ts'
import { helicopter, LiveMesh } from '../src/games/chopperValley/geometry.ts'
import { jobGoal, jobSite, jobSites, order, selectJob } from '../src/games/chopperValley/jobs.ts'
import { cottageRooms } from '../src/games/chopperValley/lakeBuildings.ts'
import { lastSeen } from '../src/games/chopperValley/rescue.ts'
import { schoolSession } from '../src/games/chopperValley/training.ts'
import { framing } from '../src/games/chopperValley/view.ts'
import { firstMorning, startDay } from '../src/games/chopperValley/workingDay.ts'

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

test('a sling flight marks the actual load, then the drop circle while the hook is attached', () => {
  const f = practiceSession('tether').flight
  f.cargo.x += 8
  const pickup = tracked(f)
  assert.equal(pickup.site.x, f.cargo.x)
  assert.equal(pickup.radius, 4)
  assert.equal(pickup.floor, 5)
  f.cargo.line = {}
  assert.deepEqual(tracked(f), { site: f.cargo.to, radius: 5 })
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
  f.rooms = cottageRooms()
  const spot = collection('relay')
  assert.equal(tracked(f).site.x, spot.entrance.x)
  Object.assign(f.pilot, { x: spot.x, y: spot.y - 0.7, z: spot.z })
  f.rooms.resume(f, 0)
  assert.equal(tracked(f).site.x, spot.x)
  assert.ok(tracked(f).floor > spot.shelf)
  f.kit.place = 'hands'
  f.rooms = cottageRooms()
  Object.assign(f.pilot, { x: -658, y: 60, z: 0 })
  assert.equal(tracked(f).radius, 3.25)
  f.kit.transfer = { action: 'put' }
  assert.equal(tracked(f), undefined)
})

test('a forest search can mark the pack but never turns a whistle bearing into a visible target', () => {
  const f = practiceSession('forest').flight
  assert.equal(tracked(f).site.x, lastSeen.x)
  Object.assign(f.pilot, lastSeen)
  assert.equal(tracked(f), undefined)
  Object.assign(f.day.jobs[f.day.selected].rescue, { answer: f.time, bearing: 0.4 })
  assert.equal(tracked(f), undefined)
})
