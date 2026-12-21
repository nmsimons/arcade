import { admit, onDuty } from './admission.ts'
import { northBank, rescueStart, rescueGoal, rescueTask, updateRescue, type Call } from './rescue.ts'
import type { WorkingFlight } from './workingDay.ts'
import { notify, settle, type Booking } from './daybook.ts'
import { pads } from './valley.ts'
import { people } from './residents.ts'
import { mainStreet, neighbours, riverside } from './district.ts'
import { begin, journeyFloor, pause, trail } from './errands.ts'
import { collection, filterBench } from './consignments.ts'
import { parcels, type Parcel } from './supplies.ts'
import { crown, descent } from './summit.ts'
import { handleMark } from './boarding.ts'
import { stand } from './footwork.ts'
import { dt, type Flight } from './flight.ts'

type Building = (typeof riverside)[keyof typeof riverside]
type Person = Flight['staff'][number]
type Spot = { x: number; y: number; z: number }
type BookingInfo = {
  title: string
  client: string
  from: string
  to: string
  fare: number
  request: string
} & (
  | { kind: 'freight'; porch: Building; parcel: Parcel }
  | { kind: 'passenger'; side: number; plan: string; arrival: string; sights?: string[]; call?: Call }
)

// A booking refers to a real address or one particular resident. The
// dispatch copy, chart, interaction and receipt all use the same record.
export const jobs = {
  relay: {
    title: 'The spare relay',
    client: 'ken',
    from: 'Riverside',
    to: 'Dam works',
    fare: 15800,
    kind: 'freight',
    porch: riverside.powerhouse,
    parcel: 'relay',
    request:
      'Kit has my spare relay at Riverside Dispatch. Can you leave the yellow case on the porch at Blackwood Hydro?',
  },
  crag: {
    title: 'First pitch',
    client: 'doug',
    from: 'Town green',
    to: 'Box Canyon',
    fare: 19100,
    kind: 'passenger',
    side: 1,
    plan: 'Reading the climbing guide',
    arrival: 'Picking a line up the face',
    request:
      'I’ve collected my ropes from Pike’s. Drop me past the rapids so I can start the north face before lunch.',
  },
  tour: {
    title: 'A window seat',
    client: 'sylvie',
    from: 'Town green',
    to: 'Town green',
    fare: 25900,
    kind: 'passenger',
    side: -1,
    plan: 'Tracing the flight on a map',
    arrival: 'Looking back towards the peaks',
    sights: ['Fire lookout', 'Dam works'],
    request:
      'I’d love a good look at the fire tower, then the dam. Two slow passes and back to the green, please.',
  },
  filters: {
    title: 'Clean water',
    client: 'ray',
    from: 'Freight depot',
    to: 'Logging camp',
    fare: 15300,
    kind: 'freight',
    porch: riverside.mess,
    parcel: 'filters',
    request:
      'Our filters came through the tunnel this morning. Put the carton beside the sink in the logging camp kitchen.',
  },
  shore: {
    title: 'Back to the tents',
    client: 'lou',
    from: 'Lake shore',
    to: 'Canyon camp',
    fare: 21400,
    kind: 'passenger',
    side: 1,
    plan: 'Looking for grebes',
    arrival: 'Checking the field guide',
    request:
      'I’ve spent two days watching the birds up on the lake. Pick me up on the shore and take me back to camp.',
  },
  shears: {
    title: 'Shearing day',
    client: 'joy',
    from: 'Town green',
    to: 'South muster',
    fare: 11900,
    kind: 'freight',
    porch: riverside.shearing,
    parcel: 'shears',
    request: 'Pike Hardware has sharpened my blades. The red toolbox goes to the front of the shearing shed.',
  },
  return: {
    title: 'Off the wall',
    client: 'doug',
    from: 'Granite crown',
    to: 'Canyon camp',
    fare: 20600,
    kind: 'passenger',
    side: -1,
    plan: 'Looking for the helicopter',
    arrival: 'Logging the climb',
    request:
      'I made the summit! I’m on the rock shelf at the start of the descent trail. Can you take me back to my tent?',
  },
  watch: {
    title: 'Changing the watch',
    client: 'nate',
    from: 'Town green',
    to: 'Fire lookout',
    fare: 14900,
    kind: 'passenger',
    side: 1,
    plan: 'Reading the weather report',
    arrival: 'Checking the wind',
    request: 'I’m on fire watch tonight. Give me a lift to the clearing below the tower with my kit.',
  },
  lost: {
    title: 'Two whistles',
    client: 'lou',
    from: 'Logging camp',
    to: 'Riverside hospital',
    fare: 28200,
    kind: 'passenger',
    side: 1,
    call: 'woods',
    plan: 'Listening for a whistle',
    arrival: 'Waiting for Sal',
    request:
      'Ray found Lou’s pack northeast of the logging camp. Orange jacket, two whistles. Bring Lou in for a check.',
  },
  ledge: {
    title: 'Above the bridge',
    client: 'robin',
    from: 'North bank',
    to: 'Riverside hospital',
    fare: 33600,
    kind: 'passenger',
    side: 1,
    call: 'cliff',
    plan: 'Signalling from the first ledge',
    arrival: 'Waiting for an ankle X-ray',
    request:
      'Robin twisted an ankle above the canyon bridge. First ledge on the north face. Get up there and rope down together.',
  },
  survey: {
    title: 'The water line',
    client: 'miho',
    from: 'Dam works',
    to: 'Lake shore',
    fare: 14800,
    kind: 'passenger',
    side: -1,
    plan: 'Reviewing the gauge readings',
    arrival: 'Checking the level of the lake',
    request:
      'I’ve finished at the turbines. I need to get back to the jetty above the dam for the afternoon readings.',
  },
  rounds: {
    title: 'House calls',
    client: 'sal',
    from: 'Riverside hospital',
    to: 'Lake shore',
    fare: 19600,
    kind: 'passenger',
    side: -1,
    plan: 'Reading the visit list',
    arrival: 'Checking the cottage numbers',
    request: 'Three visits at the cottages above the dam today. Pick me up outside the hospital.',
  },
  relief: {
    title: 'End of watch',
    client: 'nate',
    from: 'Fire lookout',
    to: 'Town green',
    fare: 13600,
    kind: 'passenger',
    side: -1,
    plan: 'Watching the tree line',
    arrival: 'Filing a report',
    request: 'Fran’s taken my shift. I’ll walk down to the clearing. Can you get me home in time for supper?',
  },
  hiking: {
    title: 'A long walk home',
    client: 'robin',
    from: 'Town green',
    to: 'Box Canyon',
    fare: 18100,
    kind: 'passenger',
    side: 1,
    plan: 'Checking the trail map',
    arrival: 'Finding the suspension bridge',
    request:
      'I want to hike the whole length of the canyon back to the hotel. Start me at the far end, by the sink.',
  },
  clinic: {
    title: 'Back to the surgery',
    client: 'sal',
    from: 'Lake shore',
    to: 'Riverside hospital',
    fare: 17600,
    kind: 'passenger',
    side: 1,
    plan: 'Finishing the visit notes',
    arrival: 'Reviewing the next appointments',
    request: 'My last patient is doing well. I’m ready to head back to Riverside for the afternoon clinic.',
  },
} satisfies Record<string, BookingInfo>

export type JobId = keyof typeof jobs
const roster: JobId[][] = [
  ['relay'],
  ['crag'],
  ['tour'],
  ['return', 'filters'],
  ['lost'],
  ['watch', 'shears'],
  ['relief'],
  ['rounds'],
  ['clinic', 'hiking'],
  ['ledge'],
  ['shore'],
  ['survey'],
]
export function firstBooking(id: JobId) {
  return roster.findIndex((list) => list.includes(id)) + 1
}

export function bookings(day: number) {
  return roster[(day - 1) % roster.length]
}

export function order(job: Booking): BookingInfo {
  return jobs[job.id]
}
export function client(job: Booking) {
  return people.find((person) => person.id === order(job).client)!
}
export function introduction(job: Booking) {
  const person = client(job)
  if (!person.visitor) return person.job
  const home = person.home
  if (home.number !== undefined) return 'Guest at ' + mainStreet.hotel.name + ', room ' + (11 + home.number)
  return (person.id === 'doug' ? 'Climber' : 'Birdwatcher') + ' at ' + home.name + ', Canyon Camp'
}
// A navigation fix only. Leave the top of the big climb bare granite.
const summitFix = { name: 'Granite crown', x: descent[0][0] + 2, y: descent[0][1] - 1, z: crown - 0.143 }
let fixes: typeof pads
export const jobSites = () => (fixes ??= [...pads, summitFix, northBank])
const site = (name: string) => jobSites().find((p) => p.name === name)!
const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y)
const porch = (b: Building) => ({ x: b.x, y: b.y + b.d / 2 + 1.15, z: b.lot.z })
const inRange = (pos: Spot, goal: Spot, range: number) =>
  distance(pos, goal) <= range && Math.abs(pos.z - goal.z) < 0.42

// Replace the day's ordinary errand in place. No second copy of a guest
// remains in the hotel or tent while the real person is in the aircraft.
export function waitHere(a: Person, spot: Spot, yaw: number, action: string, watching = false) {
  const point = pause(trail(spot.x, spot.y, spot.z), action, Infinity, yaw, watching ? 'watch' : 'read')
  const trip = begin([point])
  Object.assign(a, {
    x: point.x,
    y: point.y,
    z: point.z,
    yaw,
    trip,
    crossing: false,
    waiting: 0,
    speed: 0,
    vx: 0,
    vy: 0,
  })
  a.floor = (x, y) => journeyFloor(trip, x, y)
  a.tread = undefined
  stand(a)
}

export function setUpJobs(f: WorkingFlight) {
  let parcel: Parcel | null = null
  for (const job of f.day.jobs) {
    const task = order(job)
    if (task.kind === 'freight') {
      parcel = task.parcel
      continue
    }
    const person = f.staff.find((a) => a.profile.id === task.client)!
    if (task.call) {
      job.rescue = { call: task.call, id: task.client, stage: 'search', trail: [] }
      onDuty(f, job.rescue)
      waitHere(
        person,
        rescueStart(task.call, f.day.morning.number),
        task.call === 'woods' ? 2.4 : Math.PI / 2,
        task.plan,
      )
      person.trip!.motion = 'signal'
      continue
    }
    const landing = site(task.from)
    waitHere(
      person,
      { ...landing, x: landing.x + 7.5 * task.side },
      task.side > 0 ? Math.PI : 0,
      task.plan,
      job.id === 'shore' || job.id === 'return',
    )
  }
  const { x, y, z, yaw, shelf } = collection(parcel ?? 'relay')
  Object.assign(f.kit, { freight: parcel, x, y, z, yaw, shelf })
}

export function booked(f: Flight, id: string) {
  return (
    !f.day ||
    f.day.jobs.some(
      (j) =>
        !j.paid &&
        order(j).kind === 'passenger' &&
        order(j).client === id &&
        (!j.rescue || j.rescue.stage === 'guide' || j.rescue.stage === 'pickup'),
    )
  )
}

const seconds = 1.6
function observe(f: WorkingFlight, job: Booking, name: string) {
  const stop = site(name)
  if (distance(f, stop) > 85) return 'approach'
  const height = f.z - stop.z
  if (height > 100) return 'lower'
  if (height < 18) return 'higher'
  if (Math.hypot(f.vx, f.vy) > 21) return 'slower'
  return job.dwell > 0 ? 'watch' : 'start'
}

function taskFor(f: WorkingFlight, id: string) {
  const passenger = f.rider?.person
  return passenger?.profile.id === id ? passenger : f.staff.find((a) => a.profile.id === id)
}

export function checkJobs(f: WorkingFlight) {
  const { day, kit, rider } = f
  for (const job of day.jobs) {
    if (job.paid) continue
    const task = order(job)
    if (task.kind === 'freight') {
      if (kit.place !== 'ground' || kit.transfer || kit.delivered || kit.freight !== task.parcel) continue
      if (task.parcel === 'filters') {
        if (kit.shelf !== filterBench().shelf || !inRange(kit, filterBench(), 0.05)) continue
      } else if (!inRange(kit, porch(task.porch), 3.25)) continue
      kit.delivered = true
    } else {
      const guest = taskFor(f, task.client)
      if (!guest) continue
      if (job.rescue) updateRescue(f, job, guest, dt)
      const flying =
        rider?.person === guest && rider.mode === 'riding' && !f.grounded && f.pilot.mode === 'seated'
      if (flying) job.aboard = true
      const next = task.sights?.[job.visits]
      if (next) {
        const look = flying && observe(f, job, next)
        job.dwell = look === 'start' || look === 'watch' ? job.dwell + dt : 0
        if (job.dwell >= seconds) {
          job.visits++
          job.dwell = 0
          const another = task.sights?.[job.visits]
          notify(
            day,
            f.time,
            another ? 'Tower in sight · Next stop, ' + another : 'Both sights seen · Back to the green',
          )
        }
        continue
      }
      // The fee is earned only after the guest has flown and both boots
      // have left the rear step. A flyover or a pilot arriving alone fails.
      if (!job.aboard || rider?.person === guest) continue
      const r = job.rescue
      if (r?.stage !== 'treated' && !inRange(guest, site(task.to), 19)) continue
      if (r?.call === 'cliff' && r.stage !== 'treated') {
        if (r.stage === 'pickup') {
          r.stage = 'escort'
          notify(day, f.time, 'Walk Robin to the hospital entrance')
        }
        continue
      }
      if (r) admit(f, r, guest)
      else waitHere(guest, guest, guest.yaw, task.arrival, job.id !== 'return')
    }
    settle(day, job, task.fare, f.time, task.title)
  }
}

function destination(f: WorkingFlight, job: Booking) {
  const task = order(job)
  if (task.kind === 'freight') {
    if (f.kit.place === 'ground' && f.kit.shelf) return task.from
    return task.to
  }
  if (f.rider?.person.profile.id !== task.client) return job.aboard ? task.to : task.from
  return task.sights?.[job.visits] ?? task.to
}

export function jobSite(f: WorkingFlight) {
  if (f.day.finished != null || f.day.dusk !== null) return 0
  return jobSites().indexOf(site(destination(f, f.day.jobs[f.day.selected])))
}

export function jobHint(f: WorkingFlight, job: Booking): string {
  if (job.paid) return 'Paid'
  const { kit, pilot: p } = f
  const task = order(job)
  const park = f.grounded && p.mode === 'seated' && f.engine.stage === 'running'
  if (task.kind === 'freight') {
    const target = porch(task.porch)
    const item = parcels[task.parcel].name
    const name = task.parcel === 'relay' ? 'case' : item
    if (kit.place === 'ground') {
      if (kit.shelf) return 'Pick up the ' + item + ' from ' + collection(task.parcel).where
      if (task.parcel === 'filters' && inRange(kit, target, 49))
        return 'Take the carton inside to ' + filterBench().where
      if (inRange(kit, target, 49)) return 'Move the ' + name + ' to the front door of ' + task.porch.name
      return 'Collect the ' + item + ' where you left it'
    }
    if (kit.place === 'hands' && task.parcel === 'filters' && distance(p, target) < 66)
      return f.rooms?.cut?.lot === task.porch.lot
        ? 'Put the filters on ' + filterBench().where
        : 'Take the carton inside the logging camp mess'
    if (kit.place === 'hands')
      return distance(p, target) < 66
        ? 'Set the ' + name + ' down at the front of ' + task.porch.name
        : 'Stow the ' + name + ' at the tailgate or a rear cabin door'
    const road = kit.place === 'truck'
    const vehicle = road ? f.truck : f
    if (distance(vehicle, target) < 53) {
      if (!road && park) return 'Select ground idle before unloading the ' + name
      if (p.mode === 'walking')
        return road ? 'Take the ' + name + ' from the tailgate' : 'Unload the ' + name + ' at a rear cabin door'
      if (!road && f.grounded) return 'Step out to unload the ' + name
      return road ? 'Park near ' + task.porch.name : 'Land at ' + task.to
    }
    return (road ? 'Drive to ' : 'Fly to ') + task.to + ' · ' + task.porch.name
  }
  const rider = f.rider
  const first = client(job).name.split(' ')[0]
  const guest = taskFor(f, task.client)
  if (rider?.person !== guest || !rider) {
    if (park && distance(f, site(task.from)) < 24) return 'Select ground idle before stepping out'
    if (job.rescue && guest) {
      const help = rescueTask(f, job.rescue, guest)
      if (help) return help
    }
    if (!guest || (!job.aboard && distance(p, guest) > 48))
      return 'Meet ' + client(job).name + ' at ' + task.from
    if (distance(f, guest) >= 21 || Math.abs(f.z - guest.z) >= 0.31) return 'Land within 20 m of ' + first
    return 'Walk over to ' + first + ' and invite them aboard'
  }
  const door = (rider.side > 0 ? 'right' : 'left') + ' rear door'
  if (rider.mode === 'coming' || rider.mode === 'waiting')
    return rider.assist
      ? 'Waiting for ' + first
      : 'Open the ' + door + ' for ' + first + ' · Stand beside the handle'
  if (rider.mode === 'boarding') return first + ' is boarding'
  if (rider.mode !== 'riding') return 'Give ' + first + ' room to step out'
  const sight = task.sights?.[job.visits]
  if (sight) {
    if (f.grounded) return 'Take ' + first + ' up for a view of ' + sight
    switch (observe(f, job, sight)) {
      case 'approach':
        return 'Slow pass over ' + sight + ' · 18–100 m above the site'
      case 'higher':
        return 'Climb to at least 18 m above ' + sight
      case 'lower':
        return 'Descend below 100 m above ' + sight
      case 'slower':
        return 'Slow to 21 m/s for a good view'
      default:
        return 'Keep ' + sight + ' in view · ' + Math.floor((100 * job.dwell) / seconds) + '%'
    }
  }
  if (!job.aboard || !inRange(f, site(task.to), 14)) return 'Fly ' + first + ' to ' + task.to
  if (park) return 'Select ground idle before letting ' + first + ' off'
  return p.mode === 'seated' ? 'Step out to let ' + first + ' off' : 'Open the ' + door + ' for ' + first
}

export function waypoint(f: WorkingFlight): Spot & { label: string; bearing?: boolean } {
  const { day, kit, pilot, truck } = f
  if (day.dusk !== null) return { ...neighbours.pilot.lot, label: 'Home' }
  if (day.finished != null) return { ...site('Riverside'), label: 'Base' }
  const job = day.jobs[day.selected]
  const task = order(job)
  if (task.kind === 'freight') {
    const target = porch(task.porch)
    if (kit.place === 'ground') return { x: kit.x, y: kit.y, z: kit.z, label: parcels[task.parcel].label }
    if (kit.place === 'hands' || pilot.mode === 'driving') {
      if (distance(pilot, target) < 64 || kit.place === 'truck') return { ...target, label: 'Door' }
      if (distance(pilot, truck) < distance(pilot, f))
        return { x: truck.x - 2.9 * truck.c, y: truck.y - 2.9 * truck.s, z: truck.z, label: 'Truck' }
    }
    if (kit.place === 'truck') return { x: truck.x, y: truck.y, z: truck.z, label: 'Truck' }
  } else if (f.rider?.person.profile.id === task.client) {
    if (f.rider.mode !== 'riding' || inRange(f, site(task.to), 17))
      return { ...handleMark(f, f.rider.side), z: f.z, label: 'Door' }
  } else {
    const guest = taskFor(f, task.client)
    if (guest && job.rescue && job.rescue.stage !== 'pickup') return rescueGoal(f, job.rescue, guest)
    if (guest && (job.aboard || distance(guest, pilot) < 47 || pilot.mode === 'driving')) {
      return { x: guest.x, y: guest.y, z: guest.z, label: client(job).name.split(' ')[0] }
    }
  }
  return { x: f.x, y: f.y, z: f.z, label: 'Heli' }
}
