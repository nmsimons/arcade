import type { Controls, Flight } from './flight.ts'
import { cottageRooms } from './lakeBuildings.ts'
import { locate } from './errands.ts'
import { support } from './traversal.ts'
import { startDay, stepDay, tomorrow, firstMorning, bedtimeBlocker, type WorkingFlight } from './workingDay.ts'
import { escortInside } from './admission.ts'
import { stand } from './footwork.ts'
import { order, waitHere, firstBooking, jobSites, jobs } from './jobs.ts'
import { tankLitres } from './engine.ts'
import type { Morning } from './daybook.ts'

export const saveKey = 'chopper-valley:blackwood:day:1'
type Store = Pick<Storage, 'getItem' | 'setItem'>
type Person = Flight['staff'][number]

// Save motion, work and possessions. The surveyed routes, mesh buffers,
// ground functions and references to other actors belong to this build.
function resident(person: Person) {
  const { x, y, z, yaw, speed, vx, vy, crossing, along, waiting, trip } = person
  return {
    id: person.profile.id,
    x,
    y,
    z,
    yaw,
    speed,
    vx,
    vy,
    crossing,
    along,
    waiting,
    trip: trip && {
      next: trip.next,
      passing: trip.passing,
      stalled: trip.stalled,
      action: trip.action,
      elapsed: trip.elapsed,
      motion: trip.motion,
      level: trip.level,
      wait: trip.wait,
      duration: trip.duration,
    },
  }
}

function snapshot(f: WorkingFlight) {
  return {
    ...f,
    ground: undefined,
    terrain: undefined,
    rooms: undefined,
    level: f.rooms?.level ?? 0,
    pilot: { ...f.pilot, parking: undefined, floor: undefined, tread: undefined },
    truck: { ...f.truck, tracks: undefined },
    parking: f.parking.moved,
    staff: f.staff.map(resident),
    rider: f.rider && { ...f.rider, person: resident(f.rider.person) },
  }
}

function restore(state: ReturnType<typeof snapshot>) {
  const { level, parking, staff, rider, truck, pilot, ...body } = state
  const f = startDay(
    body.day.morning,
    false,
    body.day.jobs.map((j) => j.id),
  )
  if (
    !Number.isFinite(body.time) ||
    !Number.isFinite(body.engine.fuel) ||
    body.engine.fuel < 0 ||
    body.engine.fuel > tankLitres ||
    body.crash ||
    !body.day.jobs.length ||
    body.day.jobs.some((j) => !order(j))
  )
    throw Error('Invalid shift')
  const initialKit = f.kit
  Object.assign(f, body)
  const legacy = typeof f.kit.freight === 'boolean'
  // The first playable saves used one yellow case and a boolean. Keep
  // anything the pilot has already moved exactly where they left it.
  if (legacy) {
    const freight = f.day.jobs.map(order).find((t) => t.kind === 'freight')
    f.kit.freight = freight?.parcel ?? null
    f.kit.shelf = 0
    if (
      f.kit.place === 'ground' &&
      !f.kit.transfer &&
      !f.kit.delivered &&
      Math.hypot(f.kit.x - 5, f.kit.y - 2.4) < 0.1
    )
      f.kit = initialKit
  }
  Object.assign(f.truck, truck)
  for (const moved of parking) {
    const car = f.parking.cars.find((a) => a.id === moved.id)
    if (!car) continue
    f.parking.mask |= 1 << car.index
    f.parking.moved.push(Object.assign(car, moved))
  }
  const residents = new Map(f.staff.map((p) => [p.profile.id, p]))
  function actor(saved: ReturnType<typeof resident>) {
    const { id, trip, ...pose } = saved
    const a = residents.get(id)!
    const booking = f.day.jobs.find((j) => order(j).kind === 'passenger' && order(j).client === id)
    // Waiting guests in old, untouched bookings now use the meeting
    // point printed on the new board. Never move a guest mid-journey.
    if (
      legacy &&
      trip &&
      booking &&
      !booking.paid &&
      !booking.aboard &&
      (booking.id === 'crag' || booking.id === 'return')
    )
      return a
    Object.assign(a, pose)
    if (trip && booking?.rescue?.admission) escortInside(a, booking.rescue.admission)
    else if (trip && booking) waitHere(a, pose, pose.yaw, trip.action, trip.motion === 'watch')
    if (trip && a.trip) {
      Object.assign(a.trip, trip)
      // JSON encodes an unbounded wait at the end of a route as null.
      a.trip.wait = trip.wait ?? Infinity
      a.trip.duration = trip.duration ?? Infinity
      // A finished route stops ticking. Place a settled occupant at
      // the current fixture even when an older floor plan moved it.
      const stop = a.trip.path.at(-1)
      if (stop?.lot && a.trip.next === a.trip.path.length && !a.speed) {
        a.x = stop.x
        a.y = stop.y
      }
      locate(a.trip, a.x, a.y)
      if (a.trip.inside) a.z = a.floor(a.x, a.y)
    } else {
      a.trip = undefined
      a.tread = undefined
      a.floor = (x, y) => support(x, y, f.parking)
    }
    for (const foot of a.feet) {
      foot.x = a.x - Math.sin(a.yaw) * foot.side * 0.13
      foot.y = a.y + Math.cos(a.yaw) * foot.side * 0.13
      foot.z = a.z
      foot.yaw = a.yaw
    }
    return a
  }
  f.staff = staff.map(actor)
  if (rider) f.rider = { ...rider, person: residents.get(rider.person.id)! }
  if (rider && !f.staff.includes(f.rider!.person)) actor(rider.person)
  f.pilot = { ...pilot, parking: f.parking }
  f.rooms = cottageRooms()
  f.rooms.resume?.(f, level)
  return f
}

type Tick = { input: Controls; wind: number; repeat?: number }

// Keep the exact stick samples for a swing or climb. A long hold on a
// rope only needs one input and a tick count, even across many saves.
function packInputs(ticks: Tick[]) {
  const runs: Tick[] = []
  let last = ''
  for (const tick of ticks) {
    const sample = JSON.stringify(tick.input)
    const run = runs.at(-1)
    if (run && run.wind === tick.wind && sample === last) run.repeat = (run.repeat ?? 1) + (tick.repeat ?? 1)
    else runs.push({ ...tick })
    last = sample
  }
  return runs
}
type Save = {
  morning: Morning
  state?: ReturnType<typeof snapshot>
  dream?: boolean
  tail?: Tick[]
  selected?: number
}

function validMorning(m: Morning) {
  return (
    m &&
    Number.isSafeInteger(m.number) &&
    m.number > 0 &&
    Number.isSafeInteger(m.balance) &&
    m.aircraft &&
    [m.aircraft.x, m.aircraft.y, m.aircraft.z, m.aircraft.yaw, m.aircraft.fuel].every(Number.isFinite) &&
    m.aircraft.fuel >= 0 &&
    m.aircraft.fuel <= tankLitres
  )
}

export function savedMorning() {
  try {
    const save = JSON.parse(localStorage.getItem(saveKey) ?? 'null')
    if (save && validMorning(save.morning)) return save.morning as Morning
  } catch {
    /* Storage may be disabled in this browser. */
  }
}

function checkpoint(f: WorkingFlight) {
  const p = f.pilot
  return (
    !f.day.jobs.some((j) => j.rescue?.stage === 'rig' || j.rescue?.stage === 'descent') &&
    !p.rappel &&
    !p.travel.lifeline &&
    !p.travel.line &&
    !p.travel.ascent &&
    (p.mode === 'seated' ||
      p.mode === 'driving' ||
      (p.mode === 'walking' && (p.travel.mode === 'ground' || p.travel.mode === 'swim')))
  )
}

// Local playtesting starts at the search site. Use a fresh in-memory
// slot so neither a reload nor a crash can alter the player's real day.
export function practiceSession(name: string | null) {
  const id = name === 'forest' ? 'lost' : name === 'cliff' ? 'ledge' : undefined
  if (!id) return
  const morning = firstMorning()
  morning.number = firstBooking(id)
  const { x, y, z } = jobSites().find((p) => p.name === jobs[id].from)!
  Object.assign(morning.aircraft, { x, y, z })
  const f = startDay(morning)
  Object.assign(f.pilot, { x: x + 2.37, y: y + 0.49, z, yaw: -Math.PI / 2 })
  f.rooms = cottageRooms()
  f.rooms.resume?.(f, 0)
  f.time = 3
  stand(f.pilot)
  let value = JSON.stringify({ morning, state: snapshot(f) })
  return workingSession({
    getItem: () => value,
    setItem: (_, data) => {
      value = data
    },
  })
}

// A single atomic write contains both the current shift and its morning.
// Once a crash begins the only resumable state is the original morning,
// even if the tab closes while the aircraft is still coming to rest.
export function workingSession(store?: Store) {
  let current: string | null = null
  let ready = true
  let status = ''
  try {
    store ??= localStorage
    current = store.getItem(saveKey)
  } catch {
    ready = false
  }
  let f: WorkingFlight
  const recent: Tick[] = []
  let base = ''
  let resumed = false
  function load() {
    if (!current) return startDay()
    const save = JSON.parse(current) as Save
    if (!validMorning(save.morning)) throw Error('Invalid morning')
    if (!save.state) return startDay(save.morning, save.dream)
    try {
      const active = restore(save.state)
      active.day.morning = save.morning
      base = JSON.stringify(save.state)
      for (const tick of save.tail ?? []) {
        const count = tick.repeat ?? 1
        if (!Number.isSafeInteger(count) || count <= 0 || count > 60 * 60 * 24 * 60)
          throw Error('Invalid input sequence')
        for (let i = 0; i < count; i++) stepDay(active, tick.input, tick.wind)
        recent.push(tick)
      }
      if (active.crash) {
        base = ''
        recent.length = 0
        return startDay(save.morning, true)
      }
      if (save.selected !== undefined && active.day.jobs[save.selected]) active.day.selected = save.selected
      resumed = true
      return active
    } catch {
      base = ''
      recent.length = 0
      status = 'Restored the morning checkpoint'
      return startDay(save.morning)
    }
  }
  try {
    f = load()
  } catch {
    ready = false
    f = startDay()
  }
  let savedAt = f.time
  function write(data: string) {
    if (ready && store) {
      try {
        if (store.getItem(saveKey) !== current) {
          ready = false
          status = 'Another tab saved this day. Reload to resume it.'
          return
        }
        store.setItem(saveKey, data)
        current = data
        return
      } catch {
        ready = false
      }
    }
    status ||= 'Autosave unavailable on this device'
  }
  function save() {
    const morning = f.day.morning
    if (f.crash) {
      write(JSON.stringify({ morning, dream: true }))
    } else {
      // A climber or swinging pilot has live references to specific
      // holds and lines. Replay only the steps since the last firm
      // footing, instead of trying to persist the geometry itself.
      if (checkpoint(f)) {
        base = JSON.stringify(snapshot(f))
        recent.length = 0
      }
      if (!base) base = JSON.stringify(snapshot(startDay(morning)))
      if (recent.length > 1) {
        const runs = packInputs(recent)
        recent.length = 0
        for (const run of runs) recent.push(run)
      }
      write(
        '{"morning":' +
          JSON.stringify(morning) +
          ',"state":' +
          base +
          ',"tail":' +
          JSON.stringify(recent) +
          ',"selected":' +
          f.day.selected +
          '}',
      )
    }
    savedAt = f.time
  }
  if (!base) save()
  function wake(morning: Morning, dream: boolean) {
    f = startDay(morning, dream)
    recent.length = 0
    save()
    return f
  }
  return {
    get flight() {
      return f
    },
    get warning() {
      return status
    },
    resumed,
    save,
    tick(input: Controls, wind: number) {
      const dusk = f.day.dusk
      const earnings = f.day.earnings
      const pump = f.engine.refuelling
      const crash = f.crash
      const mode = f.pilot.mode
      stepDay(f, input, wind)
      if (f.crash) {
        if (!crash) save()
        return
      }
      recent.push({ input, wind })
      if (
        input.toggleLight ||
        f.day.earnings !== earnings ||
        dusk !== f.day.dusk ||
        (pump && !f.engine.refuelling) ||
        f.time - savedAt >= (f.engine.refuelling ? 1 : 6) ||
        (mode !== f.pilot.mode && checkpoint(f))
      )
        save()
    },
    sleep(recover = false) {
      if (bedtimeBlocker(f)) return f
      return wake(tomorrow(f, recover), false)
    },
    restart() {
      return wake(f.day.morning, !!f.crash)
    },
  }
}
