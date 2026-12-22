import test from 'node:test'
import assert from 'node:assert/strict'
import { workingSession, saveKey } from '../src/games/chopperValley/autosave.ts'
import { startDay, stepDay, firstMorning, atDesk } from '../src/games/chopperValley/workingDay.ts'
import { story } from '../src/games/chopperValley/story/book.ts'
import { opening } from '../src/games/chopperValley/story/runtime.ts'
import { storyState } from '../src/games/chopperValley/conversation.ts'
import { neutral, dt } from '../src/games/chopperValley/flight.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { walkAt } from '../src/games/chopperValley/buildings/walking.ts'
import { local, worldVector } from '../src/games/chopperValley/buildings/axes.ts'
import { cottageRooms } from '../src/games/chopperValley/lakeBuildings.ts'
import { nearbyPerson } from '../src/games/chopperValley/staff.ts'
import { people } from '../src/games/chopperValley/residents.ts'
import { bagAction } from '../src/games/chopperValley/supplies.ts'
import { jobs, firstBooking } from '../src/games/chopperValley/jobs.ts'
import { workingPose } from '../src/games/chopperValley/chores.ts'

const resident = (f, id) => f.staff.find((a) => a.profile.id === id)
const tick = (f, input = {}) => stepDay(f, { ...neutral(), ...input }, 0)
const use = { action: true }
const leave = { talk: 'leave' }
function place(f, x, y, z, yaw = 0, level = 0) {
  Object.assign(f.pilot, { x, y, z, yaw, floor: undefined, tread: undefined })
  f.rooms = cottageRooms()
  f.rooms.resume(f, level)
  stand(f.pilot)
}

// Find an open patch on the actual storey. No moving the shopkeeper out
// from behind a counter, and no walking through a partition to reach one.
function visit(f, id) {
  const a = resident(f, id),
    lot = a.trip.inside,
    level = a.trip.level
  const nav = lot && walkAt(lot)(level)
  for (let i = 0; i < 32; i++) {
    const theta = (lot ? 0 : Math.PI / 2) + (i * Math.PI) / 16
    const x = a.x + 1.28 * Math.cos(theta),
      y = a.y + 1.28 * Math.sin(theta)
    if (nav && !nav.clear(local(lot, x, y))) continue
    place(f, x, y, a.z, theta - Math.PI, level)
    if (nearbyPerson(f) === a && !atDesk(f) && !bagAction(f)) return a
  }
  assert.fail('No place to talk to ' + id)
}

function choose(f, topic) {
  const talk = f.conversation.choices.findIndex((c) => c.id === topic)
  assert.ok(talk >= 0, f.conversation.name + ' ' + topic)
  tick(f, { talk })
}

function paths(choices) {
  return choices.flatMap((c) => (c.replies ? paths(c.replies).map((path) => [c, ...path]) : [[c]]))
}

test('every resident can give local advice, branch and remember the chosen replies', () => {
  assert.deepEqual(Object.keys(story.cast).sort(), people.map((p) => p.id).sort())
  const greetings = new Set()
  for (const { id, name } of people) {
    const f = startDay(firstMorning(), false, [])
    const { choices } = story.scenes[story.cast[id].scene]
    f.time = 3
    visit(f, id)
    tick(f, use)
    assert.equal(f.conversation?.name, name)
    greetings.add(f.conversation.line)
    const branches = paths(choices)
    assert.ok(choices.some((c) => !c.replies) && choices.some((c) => c.replies?.length >= 2), name)
    const memories = new Set()
    for (const path of branches) {
      for (const c of path) {
        choose(f, c.id)
        assert.equal(f.conversation.line, c.answer)
        if (c.replies)
          assert.deepEqual(
            f.conversation.choices.map((c) => c.id),
            c.replies.map((c) => c.id),
          )
      }
      const nested = path.at(-2)?.replies
      if (nested) assert.ok(!f.conversation.choices.some((c) => nested.some((r) => r.id === c.id)))
      tick(f, leave)
      tick(f, use)
      assert.equal(f.conversation.line, path.at(-1).recall)
      memories.add(f.conversation.line)
    }
    assert.equal(memories.size, branches.length, name)
  }
  assert.equal(greetings.size, people.length)
})

test('the person being addressed looks up, pauses their errand and resumes it on the same footpath', () => {
  const f = startDay()
  f.time = 3
  const kit = visit(f, 'kit'),
    bo = resident(f, 'bo')
  const initial = kit.trip.wait,
    other = bo.trip.wait
  for (let i = 0; i < 60; i++) tick(f)
  const busy = workingPose(kit, f.time)
  tick(f, { interact: true })
  assert.equal(f.conversation.id, 'kit')
  const began = kit.trip.wait
  for (let i = 0; i < 90; i++) tick(f)
  assert.equal(kit.trip.wait, began)
  assert.ok(bo.trip.wait < other - (initial - began) - 1.4)
  assert.ok(Math.cos(kit.yaw - f.pilot.yaw) < -0.995)
  const look = workingPose(kit, f.time, f.conversation.spoken)
  assert.ok(look.look > busy.look + 0.15)
  assert.equal(look.prop, busy.prop)
  choose(f, 'local')
  for (let i = 0; i < 25; i++) tick(f)
  const speaking = workingPose(kit, f.time, f.conversation.spoken)
  assert.ok(speaking.hand(1)[2] > look.hand(1)[2] + 0.2)
  tick(f, leave)
  for (let i = 0; i < 65; i++) tick(f)
  assert.ok(kit.trip.wait < began - 1)
  assert.equal(kit.attention, 0)
  assert.ok(Math.cos(kit.yaw - kit.trip.path[0].face) > 0.999)
})

test('the pilot can leave a conversation on foot, and cannot talk through a hospital wall or between floors', () => {
  const f = startDay()
  f.time = 3
  const a = visit(f, 'doug')
  tick(f, use)
  assert.equal(f.conversation.id, 'doug')
  for (let i = 0; i < 64; i++) tick(f, { walk: { x: 0, y: 1 } })
  assert.ok(f.pilot.y - a.y > 3.1)
  assert.equal(f.conversation, undefined)
  const sal = visit(f, 'sal')
  const lot = sal.trip.inside
  const nav = walkAt(lot)(0)
  const across = worldVector(lot, 0, 2.3)
  place(f, sal.x + across.x, sal.y + across.y, sal.z)
  assert.equal(f.rooms.cut?.lot, lot)
  const here = local(lot, f.pilot.x, f.pilot.y)
  assert.ok(nav.clear(here))
  assert.ok(!nav.across(here, local(lot, sal.x, sal.y)))
  tick(f, { talk: 'open' })
  assert.equal(f.conversation, undefined)
  const guest = visit(f, 'robin')
  assert.equal(guest.trip.level, 1)
  place(f, f.pilot.x, f.pilot.y, 0.075)
  tick(f, { talk: 'open' })
  assert.equal(f.conversation, undefined)
})

test('a story follows the pilot across saves and mornings, but only the current day is a bad dream', () => {
  let value = null
  const storage = {
    getItem: () => value,
    setItem(key, data) {
      assert.equal(key, saveKey)
      value = data
    },
  }
  let session = workingSession(storage),
    f = session.flight
  const press = (input) => session.tick({ ...neutral(), ...input }, 0)
  const bed = { ...f.pilot }
  f.time = 3
  visit(f, 'martin')
  press(use)
  assert.ok(!f.conversation.choices.some((c) => c.id === 'story'))
  press(leave)
  visit(f, 'doug')
  press(use)
  const topic = story.scenes[story.cast.doug.scene].choices.find((c) => c.id === 'personal')
  const follow = topic.replies.find((c) => c.id === 'first')
  const callback = story.events.find((e) => e.id === 'heard-martin').question
  press({ talk: f.conversation.choices.findIndex((c) => c.id === topic.id) })
  press({ talk: f.conversation.choices.findIndex((c) => c.id === follow.id) })
  assert.equal(f.conversation.line, follow.answer)
  assert.ok(!value.includes(follow.answer) && !value.includes(topic.answer))
  session = workingSession(storage)
  f = session.flight
  assert.equal(f.conversation, undefined)
  press(use)
  assert.equal(f.conversation.line, follow.recall)
  press(leave)
  place(f, bed.x, bed.y, bed.z)
  assert.equal(atDesk(f), 'bed')
  f = session.sleep()
  assert.equal(f.day.morning.number, 2)
  f.time = 3
  visit(f, 'martin')
  press(use)
  assert.equal(f.conversation.choices[0].prompt, callback.prompt)
  press({ talk: 0 })
  assert.equal(f.conversation.line, callback.answer)
  press(leave)
  press(use)
  assert.equal(f.conversation.line, callback.recall)
  assert.ok(!f.conversation.choices.some((c) => c.id === 'story'))
  f.crash = { start: f.time }
  session.save()
  session = workingSession(storage)
  f = session.flight
  assert.ok(f.day.dream)
  assert.equal(f.day.morning.number, 2)
  assert.equal(f.memories.doug.answer, 'first')
  assert.equal(f.memories.martin, undefined)
  f.time = 3
  visit(f, 'martin')
  press(use)
  assert.equal(f.conversation.choices[0].prompt, callback.prompt)
})

test('job advice, actual deliveries and repeat conversations never award the fare twice', () => {
  for (const id of Object.keys(jobs)) {
    // Unscheduled drafts have a private shift in the editor too.
    const f = startDay({ ...firstMorning(), number: firstBooking(id) || 1 }, false, [id])
    const mission = story.missions[id]
    assert.equal(opening(story, storyState(f), mission.client).key, mission.before)
    f.day.jobs.find((j) => j.id === id).paid = true
    assert.equal(opening(story, storyState(f), mission.client).key, mission.after)
  }
  const f = startDay(firstMorning(), false, ['relay'])
  f.time = 3
  visit(f, 'kit')
  tick(f, use)
  assert.equal(f.conversation.choices[0].id, 'local')
  tick(f, use)
  assert.equal(f.conversation.line, story.scenes['relay-out-kit'].choices[0].answer)
  tick(f, leave)
  const door = jobs.relay.porch
  Object.assign(f.kit, { x: door.x, y: door.y + door.d / 2 + 1.15, z: door.lot.z, shelf: 0 })
  tick(f)
  assert.ok(f.day.jobs[0].paid)
  assert.equal(opening(story, storyState(f), 'kit').key, 'relay-in-kit')
  visit(f, 'ken')
  tick(f, use)
  assert.equal(f.conversation.line, story.scenes[story.missions.relay.after].opening)
  tick(f, use)
  tick(f, leave)
  assert.equal(f.day.earnings, jobs.relay.fare)
})
