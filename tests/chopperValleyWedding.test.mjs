import assert from 'node:assert/strict'
import dialogue from '../src/games/chopperValley/dialogue.json' with { type: 'json' }
import test from 'node:test'
import { practiceSession, summerSession } from '../src/games/chopperValley/autosave.ts'
import { neutral } from '../src/games/chopperValley/flight.ts'
import { exchange, stepExchanges } from '../src/games/chopperValley/exchanges.ts'
import { greetingTarget } from '../src/games/chopperValley/conversation.ts'
import { canCallPepper } from '../src/games/chopperValley/pepper.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { waypoint } from '../src/games/chopperValley/jobs.ts'
import { roadStops } from '../src/games/chopperValley/roadStops.ts'
import { shiftHint } from '../src/games/chopperValley/shiftGuide.ts'
import { pads } from '../src/games/chopperValley/valley.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'
import { validShift, validSummerPlan } from '../src/games/chopperValley/summerSave.ts'
import { camera, gap, invitation, lastLine, weddingCameraPose, weddingGoal, weddingGreeting, weddingHint, weddingPrompt } from '../src/games/chopperValley/wedding.ts'
import { startDay, summerMorning, tomorrow, wakeForCall } from '../src/games/chopperValley/workingDay.ts'

function morning(number) {
  const m = summerMorning(7)
  m.number = number
  m.season.plan = summerPlan(m.season, number)
  return m
}

function visit() {
  const store = {
    data: JSON.stringify({ morning: morning(42) }),
    getItem() { return this.data },
    setItem(_, data) { this.data = data },
  }
  const session = summerSession(store)
  session.flight.time = 20
  return { session, reload: () => summerSession(store) }
}
function place(f, spot) {
  Object.assign(f.pilot, spot, { z: 0 })
  stand(f.pilot)
  f.rooms.resume(f, 0)
}
const use = { ...neutral(), interact: true }
const resident = (f, id) => f.staff.find(a => a.profile.id === id)
const image = 'data:image/jpeg;base64,/9j/AA=='

test('the invitation leads to camp, then the aisle, and gives the vows and pictures room', () => {
  const s = practiceSession('wedding')
  const f = s.flight
  assert.equal(waypoint(f), undefined)
  assert.equal(shiftHint(f, false), '')
  const lou = resident(f, 'lou')
  // Lou normally takes the pier path about twenty seconds into the
  // afternoon. He mustn't walk through the chairs on either leg.
  for (let i = 0; i < 100 * 60; i++) {
    s.tick(neutral(), 0)
    assert.ok(Math.hypot(lou.x - camera.x, lou.y - 7) > 10)
  }
  assert.equal(lou.trip.action, 'Recording the sightings')
  place(f, { x: 602, y: 61 })
  assert.equal(waypoint(f).x, camera.x)
  assert.match(shiftHint(f, false), /Wedding/)
  f.pilot.mode = 'driving'
  assert.equal(waypoint(f).x, roadStops['Canyon camp'].x)
  f.pilot.mode = 'seated'
  assert.equal(waypoint(f).x, pads.find(p => p.name === 'Canyon camp').x)
  f.day.dusk = f.time
  assert.notEqual(waypoint(f)?.label, 'Wedding')
})

test('wedding practice brings Pepper along, while a distant dog is out of whistle range', () => {
  const practice = practiceSession('wedding')
  const f = practice.flight
  for (let i = 0; i < 80; i++) practice.tick(neutral(), 0)
  assert.ok(Math.hypot(f.pepper.x - f.pilot.x, f.pepper.y - f.pilot.y) < 1.5)
  assert.equal(f.pepper.awake, true)
  assert.equal(f.pepper.lost, false)
  assert.ok(canCallPepper(f))
  practice.tick({ ...neutral(), callPepper: true }, 0)
  assert.equal(f.pilot.feedback, '')

  const { session } = visit()
  place(session.flight, camera)
  assert.equal(canCallPepper(session.flight), false)
  session.tick({ ...neutral(), callPepper: true }, 0)
  assert.match(session.flight.pilot.feedback, /too far away/)
  assert.equal(session.flight.pepper.awake, false)
})

test('Jason takes out his camera for the first shot and puts it away before joining the group', () => {
  const session = practiceSession('wedding')
  const f = session.flight
  const pose = () => {
    const body = {}
    weddingCameraPose(f, body)
    return body
  }
  for (let i = 0; i < lastLine; i++) {
    assert.equal(pose().prop, undefined)
    assert.doesNotMatch(weddingPrompt(f), /camera/i)
    session.tick(use, 0)
  }
  for (let i = 0; i < 16; i++) session.tick(neutral(), 0)
  const starting = pose().hand(1)[2]
  for (let i = 0; i < 30; i++) session.tick(neutral(), 0)
  const ready = pose()
  assert.equal(ready.prop, 'camera')
  assert.ok(ready.hand(1)[2] > starting + .5)
  assert.equal(ready.gripWeight(-1), 1)
  session.tick(use, 0)
  assert.equal(pose().prop, 'camera')
  for (let i = 0; i < 80; i++) session.tick(neutral(), 0)
  assert.equal(pose().prop, undefined)
})

test('Dispatch keeps the invitation even if Jason misses Nate or skips the flowers', () => {
  const early = startDay(morning(37))
  assert.match(invitation(early.day), /lunch tin/)
  assert.match(invitation(startDay(morning(41)).day), /Canyon camp/)
  const { session, reload } = visit()
  const f = session.flight
  assert.match(resident(f, 'ken').trip.action, /lookout/)
  assert.deepEqual(f.day.jobs.map(j => j.id), ['flowers', 'pier'])
  place(f, camera)
  assert.equal(weddingPrompt(f), 'Join the wedding')
  assert.ok(weddingGoal(f).radius > 0)
  session.tick(use, 0)
  assert.equal(weddingHint(reload().flight), `Fran · ${dialogue.wedding.firstNight}`)
  assert.equal(weddingGoal(f), undefined)
  place(f, { x: 612, y: 68 })
  assert.equal(weddingHint(f), undefined)
  assert.equal(weddingPrompt(f), undefined)
  assert.equal(wakeForCall(f, {}), true)
  assert.equal(f.day.jobs[1].offer, 'radio')
  assert.equal(invitation(f.day), undefined)
  assert.equal(f.parking.upgrades.ceremony, undefined)
  place(f, camera)
  assert.equal(weddingPrompt(f), undefined)
  assert.ok(resident(f, 'jo').y < 0)
  for (const id of ['nate', 'fran', 'lena', 'gus', 'val', 'june', 'mel'])
    assert.ok(resident(f, id).x < 500, id)
  assert.equal(tomorrow(f).season.keepsakes.portrait, undefined)
})

test('Val walks around the chairs and the portrait follows the choice to step in, even across reloads', () => {
  const { session, reload } = visit()
  const f = session.flight
  place(f, camera)
  for (let i = 0; i < lastLine; i++) session.tick(use, 0)
  assert.equal(weddingPrompt(f), 'Take the picture')
  assert.deepEqual(weddingGoal(f).site, { ...camera, z: 0 })
  for (let i = 0; i < 60; i++) session.tick(neutral(), 0)
  session.tick(use, 0)
  f.day.shift.ceremony.photo.image = image
  assert.equal(tomorrow(f).season.keepsakes.portrait.withJason, false)
  assert.equal(tomorrow(f).season.keepsakes.wedding, undefined)
  for (let i = 0; i < 90; i++) session.tick(neutral(), 0)
  session.save()
  const resumed = reload()
  const g = resumed.flight
  assert.equal(weddingHint(g), `Val · ${dialogue.wedding.gap}`)
  assert.deepEqual(weddingGoal(g).site, { ...gap, z: 0 })
  assert.equal(resident(g, 'nate').trip.facing, Math.PI / 2)
  place(g, gap)
  assert.equal(weddingHint(g), `Val · ${dialogue.wedding.holdStill}`)
  assert.equal(greetingTarget(g, resident(g, 'nate')), undefined)
  for (let i = 0; i < 420; i++) resumed.tick(neutral(), 0)
  const val = resident(g, 'val')
  assert.ok(Math.hypot(val.x - camera.x, val.y - camera.y) < .15)
  assert.equal(weddingPrompt(g), 'Get in the picture')
  resumed.tick(use, 0)
  assert.equal(g.day.shift.ceremony.photo.withJason, true)
  assert.equal(greetingTarget(g, resident(g, 'june')), undefined)
  assert.equal(g.day.shift.ceremony.photo.image, undefined)
  g.day.shift.ceremony.photo.image = image
  resumed.save()
  const after = reload()
  assert.equal(after.flight.day.shift.ceremony.photo.first, image)
  assert.equal(weddingGoal(after.flight), undefined)
  // Leave everybody posed through the shutter, then reload mid-stride.
  for (let i = 0; i < 30; i++) after.tick(neutral(), 0)
  assert.equal(resident(after.flight, 'nate').y, gap.y)
  for (let i = 0; i < 110; i++) after.tick(neutral(), 0)
  const walking = resident(after.flight, 'nate')
  assert.ok(walking.speed > 0)
  after.save()
  const later = reload()
  const h = later.flight
  assert.equal(resident(h, 'nate').y, walking.y)
  for (let i = 0; i < 360; i++) later.tick(neutral(), 0)
  for (const id of ['nate', 'fran', 'lena', 'gus', 'val', 'june', 'mel', 'kit']) {
    const person = resident(h, id)
    const end = person.trip.path.at(-1)
    assert.ok(Math.hypot(person.x - end.x, person.y - end.y) < .1, id)
    assert.equal(person.trip.motion, id === 'val' ? 'photo' : 'talk')
    assert.ok(person.y > gap.y + .8)
  }
  assert.equal(weddingPrompt(h), undefined)
  const nate = resident(h, 'nate')
  assert.match(greetingTarget(h, nate).prompt, /wedding/)
  Object.assign(h.pilot, { x: nate.x, y: nate.y + 1, z: nate.z })
  weddingGreeting(h, 'nate')
  assert.equal(exchange(h).text, 'Nate · ' + dialogue.wedding.copies)
  stepExchanges(h, { ...neutral(), reply: true })
  assert.equal(exchange(h).text, 'Jason · ' + dialogue.wedding.here)
  h.time += 8
  stepExchanges(h, neutral())
  assert.equal(greetingTarget(h, nate), undefined)
  const kit = resident(h, 'kit')
  Object.assign(h.pilot, { x: kit.x, y: kit.y + 1, z: kit.z })
  assert.match(greetingTarget(h, kit).prompt, /wedding/)
  weddingGreeting(h, 'kit')
  assert.equal(exchange(h).text, 'Kit · ' + dialogue.wedding.quiet)
  h.time += 8
  stepExchanges(h, neutral())
  assert.equal(greetingTarget(h, kit), undefined)
  assert.ok(wakeForCall(h, {}))
  const next = tomorrow(h).season
  assert.equal(next.keepsakes.portrait.withJason, true)
  assert.match(summerPlan(next, 45).note, /Switchback lounge/)
  assert.equal(next.keepsakes.portrait.image, image)
  assert.equal(next.keepsakes.portrait.first, image)
  next.keepsakes.portrait.first = 'https://example.invalid/first'
  assert.ok(validSummerPlan(next))
  assert.equal(next.keepsakes.portrait.first, undefined)
  assert.equal(next.keepsakes.portrait.image, image)
  next.keepsakes.portrait.image = 'https://example.invalid/photo'
  assert.ok(validSummerPlan(next))
  assert.equal(next.keepsakes.portrait, undefined)
  h.day.shift.ceremony = { line: 99 }
  assert.ok(validShift(h.day))
  assert.equal(h.day.shift.ceremony, undefined)
})

test('leaving after Jason’s shot releases the group and keeps his original print', () => {
  const { session, reload } = visit()
  const f = session.flight
  place(f, camera)
  for (let i = 0; i <= lastLine; i++) session.tick(use, 0)
  f.day.shift.ceremony.photo.image = image
  place(f, { x: 612, y: 68 })
  for (let i = 0; i < 750; i++) session.tick(neutral(), 0)
  session.save()
  const h = reload().flight
  assert.equal(resident(h, 'fran').trip.motion, 'talk')
  assert.equal(tomorrow(h).season.keepsakes.portrait.withJason, false)
  place(h, gap)
  assert.equal(weddingGoal(h), undefined)
  assert.equal(weddingPrompt(h), undefined)
  assert.equal(weddingHint(h), undefined)
})
