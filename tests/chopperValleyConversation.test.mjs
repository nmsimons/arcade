import { stageWork } from '../src/games/chopperValley/dailyLife.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { afterWork, afterMeeting, restoreMemories } from '../src/games/chopperValley/story/runtime.ts'
import { greetingTarget, startConversation } from '../src/games/chopperValley/conversation.ts'
import { newSummer } from '../src/games/chopperValley/season.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'
import { sentiment, upset } from '../src/games/chopperValley/sentiment.ts'
import { workingSession, saveKey } from '../src/games/chopperValley/autosave.ts'
import { startDay, stepDay, firstMorning, atDesk } from '../src/games/chopperValley/workingDay.ts'
import { story } from '../src/games/chopperValley/story/book.ts'
import { neutral, dt } from '../src/games/chopperValley/flight.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { walkAt } from '../src/games/chopperValley/buildings/walking.ts'
import { local, worldVector } from '../src/games/chopperValley/buildings/axes.ts'
import { cottageRooms } from '../src/games/chopperValley/lakeBuildings.ts'
import { nearbyPerson, neighbour } from '../src/games/chopperValley/staff.ts'
import { people } from '../src/games/chopperValley/residents.ts'
import { bagAction } from '../src/games/chopperValley/supplies.ts'
import { jobs } from '../src/games/chopperValley/jobs.ts'
import { workingPose } from '../src/games/chopperValley/chores.ts'

const resident = (f, id) => f.staff.find((a) => a.profile.id === id)
const tick = (f, input = {}) => stepDay(f, { ...neutral(), ...input }, 0)
const use = { action: true }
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
  assert.fail('No place to greet ' + id)
}

test('every resident can exchange a wordless greeting and recognise a return visit', () => {
  assert.deepEqual(Object.keys(story.cast).sort(), people.map((p) => p.id).sort())
  for (const { id, name, visitor } of people) {
    const f = startDay(firstMorning(), false, [])
    f.time = 3
    visit(f, id)
    tick(f, use)
    const first = f.conversation
    assert.equal(first?.id, id, name)
    assert.equal(first.repeated, false)
    assert.equal(first.mood, visitor ? 'awkward' : 'happy')
    assert.ok(!('line' in first) && !('choices' in first))
    assert.equal(f.memories?.[id]?.met, undefined)
    for (let i = 0; i <= Math.ceil(first.duration / dt); i++) tick(f)
    assert.equal(f.conversation, undefined, name)
    assert.equal(f.memories[id].met, 1)
    tick(f, use)
    assert.equal(f.conversation?.repeated, true, name)
    assert.ok(f.conversation.duration < first.duration)
  }
})

test('the person being addressed looks up, pauses their errand and resumes it on the same footpath', () => {
  const f = startDay()
  f.time = 3
  const kit = visit(f, 'kit'),
    bo = resident(f, 'bo')
  assert.equal(neighbour(f, kit), kit.profile.name + ' · ' + kit.trip.action)
  const initial = kit.trip.wait,
    other = bo.trip.wait
  for (let i = 0; i < 60; i++) tick(f)
  const busy = workingPose(kit, f.time)
  tick(f, { interact: true })
  assert.equal(f.conversation.id, 'kit')
  const began = kit.trip.wait
  for (let i = 0; i < 32; i++) tick(f)
  assert.equal(kit.trip.wait, began)
  assert.ok(bo.trip.wait < other - (initial - began) - 0.5)
  assert.ok(Math.cos(kit.yaw - f.pilot.yaw) < -0.995)
  const look = workingPose(kit, f.time, f.conversation)
  assert.ok(look.look > busy.look + 0.15)
  assert.equal(look.prop, busy.prop)
  for (let i = 0; i < 28; i++) tick(f)
  const speaking = workingPose(kit, f.time, f.conversation)
  assert.ok(speaking.hand(1)[2] > look.hand(1)[2] + 0.1)
  tick(f, use)
  assert.equal(f.conversation, undefined)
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
  tick(f, use)
  assert.equal(f.conversation, undefined)
  const guest = visit(f, 'robin')
  assert.equal(guest.trip.level, 1)
  place(f, f.pilot.x, f.pilot.y, 0.075)
  tick(f, use)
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
  assert.equal(f.conversation.mood, 'happy')
  press(use)
  assert.equal(f.memories?.martin, undefined)
  visit(f, 'doug')
  press(use)
  for (let i = 0; i < 60; i++) press({})
  assert.equal(f.memories.doug.met, 1)
  assert.ok(!value.includes('choices') && !value.includes('conversation'))
  session = workingSession(storage)
  f = session.flight
  assert.equal(f.conversation, undefined)
  press(use)
  assert.ok(f.conversation.repeated)
  press(use)
  place(f, bed.x, bed.y, bed.z)
  assert.equal(atDesk(f), 'bed')
  f = session.sleep()
  assert.equal(f.day.morning.number, 2)
  f.time = 3
  visit(f, 'martin')
  press(use)
  assert.equal(f.conversation.mood, 'happy')
  for (let i = 0; i < 65; i++) press({})
  assert.equal(f.memories.martin.met, 2)
  f.crash = { start: f.time }
  session.save()
  session = workingSession(storage)
  f = session.flight
  assert.ok(f.day.dream)
  assert.equal(f.day.morning.number, 2)
  assert.equal(f.memories.doug.met, 1)
  assert.equal(f.memories.martin, undefined)
  f.time = 3
  visit(f, 'martin')
  press(use)
  assert.equal(f.conversation.mood, 'happy')
  assert.equal(f.conversation.repeated, false)
})

test('every active booking reserves its passengers, contacts and treatment team, including unfocused jobs', () => {
  const summer = newSummer(7)
  const roles = new Set()
  for (let day = 1; day <= 63; day++) {
    const plan = summerPlan(summer, day)
    const f = startDay({ ...firstMorning(), number: day, season: { ...summer, plan } })
    for (const job of f.day.jobs) delete job.offer
    f.day.selected = 0
    for (const { id, terms: m } of plan.jobs) {
      const people = [m.client, ...m.companions ?? []]
      for (const contact of m.contacts ?? []) {
        people.push(contact.person)
        roles.add(contact.role)
      }
      if (m.injury) people.push('sal', 'anita')
      for (const who of people) {
        const person = resident(f, who)
        assert.ok(person, who)
        assert.equal(greetingTarget(f, person), undefined, [day, id, who].join(' '))
      }
    }
  }
  assert.deepEqual(roles, new Set(['caller', 'crew', 'sender', 'receiver', 'witness']))
})

test('favors and personal visits keep their own actions without a generic greeting', () => {
  const f = startDay({ ...firstMorning(), number: 43, season: newSummer(7) })
  f.day.jobs = []
  const { shift } = f.day
  const greeting = id => greetingTarget(f, resident(f, id))
  shift.bread = { stop: 1 }
  for (const id of ['jo', 'june', 'art', 'sal', 'ruth']) assert.equal(greeting(id), undefined, id)
  shift.bread.stop = 5
  assert.equal(greeting('june'), undefined, 'June has not left the bakery yet')
  assert.equal(greeting('jo'), undefined)
  stageWork(f, resident(f, 'june'), 'afternoon')
  for (let i = 0; i < 150; i++) tick(f)
  const jo = resident(f, 'jo'), june = resident(f, 'june')
  for (const who of [jo, june]) assert.ok(who.trip.path.at(-1).chair)
  assert.equal(june.trip.company, 'present')
  assert.match(greeting('jo').prompt, /deliveries/)
  assert.match(greeting('june').prompt, /deliveries/)
  assert.ok(greeting('art'))
  shift.recovery = { stops: 1, total: 0 }
  for (const id of ['ken', 'bo']) assert.equal(greeting(id), undefined, id)
  shift.recovery.stops = 4
  assert.ok(greeting('ken'))
  const visit = startDay({ ...firstMorning(), number: 30, season: newSummer(7) })
  const eddie = resident(visit, 'eddie')
  assert.match(greetingTarget(visit, eddie).prompt, /coffee/)
  visit.day.shift.eddie = { talk: 'offer' }
  assert.equal(greetingTarget(visit, eddie), undefined)
})

test('a queued call leaves residents alone until it comes in, and a closed booking lets them go', () => {
  const f = startDay(firstMorning(), false, [])
  const job = { id: 'tour', offer: 'standby', paid: false }
  const robin = resident(f, 'robin')
  f.day.jobs = [job]
  assert.ok(greetingTarget(f, robin))
  job.offer = 'radio'
  assert.equal(greetingTarget(f, robin), undefined)
  job.closed = 'declined'
  assert.ok(greetingTarget(f, robin))
})

test('a delivery reserves the sender, then allows ordinary visits to the client after the job', () => {
  const f = startDay(firstMorning(), false, ['relay'])
  f.time = 3
  const kit = visit(f, 'kit')
  assert.equal(greetingTarget(f, kit), undefined)
  assert.equal(startConversation(f), false)
  visit(f, 'martin')
  tick(f, use)
  assert.equal(f.conversation.id, 'martin')
  assert.equal(f.conversation.mood, 'happy')
  tick(f, use)
  assert.equal(f.conversation, undefined)
  const door = jobs.relay.porch
  Object.assign(f.kit, { x: door.x, y: door.y + door.d / 2 + 1.15, z: door.lot.z, shelf: 0 })
  tick(f)
  assert.ok(f.day.jobs[0].paid)
  assert.equal(f.memories.ken.helped.relay, 1)
  visit(f, 'ken')
  tick(f, use)
  assert.equal(f.conversation.id, 'ken')
  assert.equal(f.conversation.mood, 'happy')
  for (let i = 0; i < 145; i++) tick(f)
  tick(f, use)
  assert.ok(f.conversation.repeated)
  assert.equal(f.day.earnings, jobs.relay.fare)
})

test('visitors warm up after two distinct days together, with injuries and upset taking priority', () => {
  const f = startDay(), profile = people.find(person => person.visitor)
  const person = { profile }, id = profile.id
  f.memories = afterMeeting(afterWork(undefined, 1, id, 'outing'), 1, id)
  assert.equal(f.memories[id].days, 1)
  f.day.morning.number = 2
  f.memories = restoreMemories(afterMeeting(f.memories, 2, id))
  assert.equal(sentiment(f, person), 'awkward')
  f.day.morning.number = 3
  assert.equal(sentiment(f, person), 'happy')
  upset(f, id)
  assert.equal(sentiment(f, person), 'grumpy')
  assert.equal(sentiment(f, { profile, injury: true }), 'anxious')
})
