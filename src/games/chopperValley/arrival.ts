import { pilotName } from './pilotName.ts'
import { rideInTruck } from './dogRide.ts'
import { takeWalk, walkBetween } from './dailyLife.ts'
import { currentNotice, money, pending, wakeTime } from './daybook.ts'
import type { Morning } from './daybook.ts'
import { cottageRooms } from './lakeBuildings.ts'
import { neighbours } from './district.ts'
import { localPoint, pause, trail, type Point } from './errands.ts'
import { stand } from './footwork.ts'
import { greeting } from './greeting.ts'
import { selectJob } from './jobs.ts'
import { openWalk } from './commute.ts'
import { purchasePrice, seasonLength } from './season.ts'
import { streetGround } from './valley.ts'
import { firstLook, flightTerms, gap, kitOf, type Arrival } from './arrivalGuide.ts'
import type { WorkingFlight } from './workingDay.ts'

const cabin = neighbours.pilot.lot
const start = { x: 32.9, y: 660 }
const flight = (f: WorkingFlight) => f.day.jobs.find(j => j.id === firstLook)
const seen = (sights: number) => (f: WorkingFlight) => (flight(f)?.visits ?? 0) >= sights

// Let the SUV roll out of the dark while the picture comes up.
export const rollingIn = (f: WorkingFlight) => f.day.arrival?.stage === 'road' ? { walk: { x: 0, y: 0, throttle: .62 } } : {}

export function arrive(f: WorkingFlight, from: NonNullable<Morning['arriving']>) {
  const { pilot: p, truck: d } = f
  f.day.arrival = { stage: from, since: 0, line: 0 }
  if (from === 'road') {
    Object.assign(d, { ...start, z: streetGround(start.x, start.y), c: 0, s: -1, blend: 1, ready: true })
    Object.assign(p, { mode: 'driving', ...start, z: d.z, yaw: -Math.PI / 2 })
    f.rooms = cottageRooms()
    if (f.pepper) rideInTruck(f, f.pepper)
    // Kit has come out to the edge of the pad to watch the road.
    const kit = kitOf(f)
    if (kit) takeWalk(kit, [pause(trail(-5.5, 11.6), 'Watching the road', Infinity, .1, 'look')], 'pickup', true)
    return
  }
  // A second try at the test flight starts beside the helicopter.
  const { x, y, z } = trail(-9.6, 2.4)
  f.time = wakeTime
  Object.assign(p, { x, y, z, yaw: 0 })
  stand(p)
  f.rooms = cottageRooms()
  f.rooms.resume?.(f, 0)
  if (f.pepper) Object.assign(f.pepper, trail(x - 1.3, y + .8), { nap: 0, awake: true })
  offerFlight(f)
}

function offerFlight(f: WorkingFlight) {
  const job = flight(f)
  if (!job || !pending(job)) return
  if (job.offer) job.offer = 'radio'
  selectJob(f, f.day.jobs.indexOf(job))
}

// Kit leads the way instead of waiting to be followed.
function send(f: WorkingFlight, to: Point, pace: number) {
  const a = kitOf(f)
  if (!a?.trip) return
  const { inside: lot, level } = a.trip
  takeWalk(a, walkBetween([{ x: a.x, y: a.y, z: a.z, lot, level: lot ? level : undefined, terrain: !lot }, { ...to, pace }]), 'pickup')
}

function say(f: WorkingFlight, text: string, seconds = 6.2) {
  f.day.notice = 'Kit · ' + text
  f.day.until = f.time + seconds
}

type Line = [(f: WorkingFlight, waited: number) => boolean, string, number?]
const after = (seconds: number) => (_: WorkingFlight, waited: number) => waited >= seconds
const past = (y: number) => (f: WorkingFlight) => f.truck.y < y
const lines: Record<Arrival['stage'], Line[]> = {
  road: [
    [past(622), `Welcome to Blackwood, ${pilotName}! Follow this road north, all the way to Riverside.`],
    [past(540), 'It’s the only road in, so you can’t get lost.', 4.4],
    [past(330), 'Take your time. The light’s good this evening.', 4.4],
    [past(130), 'Nearly here. Park beside Dispatch and leave the pad clear.'],
  ],
  greet: [],
  walk: [[after(3.8), 'Come on, I’ll show you where you’re sleeping.', 4.6]],
  home: [
    [after(.6), 'This is my place. It’s yours for the summer. Bed’s over there. The job board’s on the desk.'],
    [after(6.9), 'The valley needed a pilot. My friend Evie’s putting me up on her couch till fall.'],
    [after(13.2), 'We’ve got an hour of light left. Want to see what you’ll be flying?', 5],
  ],
  flight: [[(f) => f.pilot.mode === 'walking' && !f.rooms?.cut && gap(f.pilot, f) < 8,
    'She’s not much to look at, but she flies. Take me over town first.', 5],
    [seen(1), 'That’s town. The café’s good. Now swing past the fire lookout, up on the ridge.'],
    [seen(2), `And that’s the sun going. Take us home, ${pilotName}.`, 5]],
  bed: [
    [after(3.4), 'She could be yours, you know. Dispatch wants ' + money(purchasePrice) + ' for her by the end of the summer.', 7],
    [after(10.8), 'Bo can paint her up, too, once you’ve got the cash. You can charge more if your gear looks shiny and new.', 6],
    [after(17.2), 'That gives you ' + seasonLength + ' days. Get some sleep. There’ll be work on the board in the morning.'],
  ],
}

function next(f: WorkingFlight, stage: Arrival['stage']) {
  f.day.arrival = { stage, since: f.time, line: 0 }
}

export function stepArrival(f: WorkingFlight) {
  const { day, pilot: p } = f
  const a = day.arrival, kit = kitOf(f)
  if (!a || !kit) return
  if (day.repairs) {
    // Nobody gets a bill on their first evening.
    if (p.mode === 'seated') say(f, 'Well, we’re down. Bo’s seen worse.', 4.4)
    delete day.repairs
  }
  const waited = f.time - a.since
  if (!currentNotice(day, f.time)) {
    // Anything the pilot has already flown past goes unsaid.
    const next = lines[a.stage].findIndex((line, i) => i >= a.line && line[0](f, waited))
    if (next >= 0) {
      const [, text, seconds] = lines[a.stage][next]
      say(f, text, seconds)
      a.line = next + 1
    }
  }
  const settled = lines[a.stage].length === a.line
  // Someone who can't wait to fly can skip the tour of the cabin.
  if (p.mode === 'seated' && (a.stage === 'greet' || a.stage === 'walk' || a.stage === 'home')) {
    say(f, 'Straight to it? Fine by me. Come and let me in.', 5)
    return showHelicopter(f)
  }
  if (a.stage === 'road') {
    if (p.mode !== 'walking' || gap(p, kit) > 45) return
    next(f, 'greet')
    const d = gap(p, kit), u = Math.max(0, d - 1.7) / (d || 1)
    const meet = trail(kit.x + (p.x - kit.x) * u, kit.y + (p.y - kit.y) * u)
    if (openWalk(kit, meet, f.parking)) send(f, pause(meet, 'Coming over to say hello', Infinity, Math.atan2(p.y - meet.y, p.x - meet.x), 'talk'), 2.1)
  } else if (a.stage === 'greet') {
    if (p.mode !== 'walking' || gap(p, kit) > 2.7) return
    f.conversation = { id: 'kit', ...greeting('happy', false, f.time) }
    say(f, 'You made it! I’m Kit. And this must be Pepper.', 3.6)
    next(f, 'walk')
  } else if (a.stage === 'walk') {
    if (!settled) return
    if (kit.trip?.path.at(-1)?.lot !== cabin && !f.conversation)
      send(f, pause(localPoint(cabin, 0, { x: 0, y: .3 }), 'Showing you the cabin', Infinity, cabin.turn - Math.PI / 2, 'talk'), 2.1)
    if (f.rooms?.cut?.lot === cabin && kit.trip?.inside === cabin) next(f, 'home')
  } else if (a.stage === 'home') {
    if (settled && !currentNotice(day, f.time)) showHelicopter(f)
  } else if (a.stage === 'flight') {
    const job = flight(f)
    // The sun starts down as they turn for home.
    if ((seen(2)(f) || job?.paid) && day.dusk === null) day.dusk = f.time
    if (job?.paid) next(f, 'bed')
  }
}

function showHelicopter(f: WorkingFlight) {
  next(f, 'flight')
  // From here a crash comes back to the helicopter, never to the tunnel.
  f.day.morning = { ...f.day.morning, arriving: 'flight' }
  const job = flight(f)
  send(f, pause(trail(-7.5, 0), flightTerms.plan!, Infinity, 0, 'look'), 3)
  if (job) offerFlight(f)
}

