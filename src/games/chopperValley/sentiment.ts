import type { Flight } from './flight.ts'

// Sentiment belongs to the person, never to the mission or an editor cue.
export const moods = {
  happy: 'Happy',
  awkward: 'Awkward',
  anxious: 'Anxious',
  grumpy: 'Grumpy',
  cool: 'Cool',
}
export type Mood = keyof typeof moods

export function reaction(visitor: boolean, hurt: boolean, daysSinceUpset = Infinity): Mood {
  if (hurt) return 'anxious'
  if (daysSinceUpset === 0) return 'grumpy'
  if (daysSinceUpset === 1) return 'cool'
  return visitor ? 'awkward' : 'happy'
}

type Person = Flight['staff'][number]
export function familiar(f: Flight, id: string) {
  const memory = f.memories?.[id]
  const previous = (memory?.days ?? 0) - Number(memory?.met === (f.day?.morning.number ?? 1))
  return previous >= 2
}

export function sentiment(f: Flight, person: Person) {
  const { id, visitor } = person.profile
  const upset = f.memories?.[id]?.upset
  return reaction(visitor && !familiar(f, id), !!person.injury, upset === undefined ? Infinity : (f.day?.morning.number ?? 1) - upset)
}

// Stamp a game day once per person. Keep the morning snapshot immutable
// so a restart or bad dream takes back just this day's incidents.
export function upset(f: Flight, id: string) {
  const day = f.day?.morning.number ?? 1
  const before = f.memories?.[id]
  if (before?.upset === day) return
  f.memories = { ...f.memories, [id]: { ...before, upset: day } }
}

type Rider = NonNullable<Flight['rider']>
// Only the incident survives the ride. A brief correction by itself
// should never sour the trip. Let a smooth stretch settle the passenger.
const motion = new WeakMap<Rider, { speed: number; rough: number }>()

function observe(f: Flight, rider: Rider, dt: number) {
  if (rider.mode !== 'riding') return
  const id = rider.person.profile.id
  // Ines is uneasy on her first climb. A sharp bank can make her brace
  // without being a serious enough incident to upset her for the day.
  if (id === 'ines' && f.day?.shift && !rider.person.injury && !rider.truck && !rider.slide) {
    const known = !!f.day.morning.season?.keepsakes?.fernView
    const now = rider.outlook ?? 0
    const hard = Math.abs(f.roll) > .38 || Math.abs(f.rollRate) > .91 || Math.abs(f.vz) > 6
    const smooth = Math.abs(f.roll) < .17 && Math.abs(f.vz) < 3 && Math.abs(f.pitchRate) < .48
    const aim = f.grounded ? 0 : hard ? -1 : smooth ? 1 : Math.min(0, now)
    const move = dt * (f.grounded ? 1.6 : hard ? 4 : known ? .35 : .16)
    rider.outlook = now + Math.max(-move, Math.min(move, aim - now))
  }
  // An earlier low pass over a house and an uncomfortable flight are
  // separate incidents, even when the same person was there for both.
  if (f.memories?.[id]?.upset === f.day?.morning.number && (rider.truck || !f.day?.shift || f.day.shift.roughFlight)) return
  function roughRide() {
    if (!rider.truck && f.day?.shift) f.day.shift.roughFlight = true
    upset(f, id)
  }
  const truck = f.truck
  const road = !!rider.truck
  const speed = road ? truck.speed : f.vz
  let sample = motion.get(rider)
  if (!sample) {
    sample = { speed, rough: 0 }
    motion.set(rider, sample)
  }
  const change = Math.abs(speed - sample.speed)
  sample.speed = speed

  // Measure the actual touchdown. Landing a little outside the flight
  // school's soft limits is fine. A bounce or a sideways skid is not.
  if (!road && f.touchdown === f.time &&
      (f.bouncing || f.landingRate > 1.5 || f.landingSpeed > 3 || f.landingTilt > .25)) {
    roughRide()
    return
  }
  if (!road && f.grounded) {
    sample.rough = 0
    return
  }
  // A collision can come and go in a single physics step. Otherwise
  // measure sustained lateral load, rapid banking and vertical surges.
  const rough = road
    ? Math.abs(truck.spin * speed) > 6 || Math.abs(truck.slide) > 2.4 || change > dt * 8
    : Math.hypot(f.pitchRate, f.rollRate) > 1.05 || change > dt * 5
  sample.rough = Math.max(0, sample.rough + dt * (rough ? 1 : -.22))
  if (change > 2 || sample.rough > .55) roughRide()
}

export function checkRide(f: Flight, dt: number) {
  for (const passenger of f.riders) observe(f, passenger, dt)
}
