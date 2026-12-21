import { cargoHint, dropRadius, generator, rigFloor, rigRadius } from './tether.ts'
import { admit, onDuty, treatmentCot } from './admission.ts'
import type { Goal } from './goals.ts'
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
import { handleMark, pickupVehicle } from './boarding.ts'
import { stand } from './footwork.ts'
import { dt, type Flight } from './flight.ts'

type Building = (typeof riverside)[keyof typeof riverside]
type Person = Flight['staff'][number]
type Spot = { x: number; y: number; z: number }
type Freight = { kind: 'freight' } & (
  | { parcel: Exclude<Parcel, 'bolts'>; porch: Building }
  | { parcel: 'bolts'; drop: Spot & { name: string } }
)
type BookingInfo = {
  title: string
  client: string
  from: string
  to: string
  fare: number
  request: string
} & (
  | Freight
  | { kind: 'sling' }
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
      'I’ve got my ropes from Pike’s. Pick me up on the green. Happy to ride back to the helicopter in your truck.',
  },
  generator: {
    title: 'Power for the camp',
    client: 'ray',
    from: 'Mill yard',
    to: 'Logging camp',
    fare: 32700,
    kind: 'sling',
    request:
      'The generator at the mill won’t fit in the cabin. Hover over it, rappel down and attach the tether. Climb back up and fly it to the pulsing circle at camp. Release from the cockpit.',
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
  bolts: {
    title: 'At the foot of the wall',
    client: 'doug',
    from: 'Town green',
    to: 'Box Canyon',
    fare: 19800,
    kind: 'freight',
    parcel: 'bolts',
    drop: { x: 1064, y: 80, z: 6, name: 'South wall' },
    request:
      'Pike Hardware has my green bolt kit. Leave it at the foot of the south wall, 24 m south of the canyon clearing. I’d drive into town and fly from Riverside.',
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
    request: 'Fran’s taken my shift. I’ll walk down to the clearing. Can you take me back to the green?',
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
  ['tour', 'generator'],
  ['return', 'filters'],
  ['lost'],
  ['watch', 'shears'],
  ['relief', 'bolts'],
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
const deliveryRadius = 3.25
const dropPoint = (task: Freight) => task.parcel === 'bolts' ? task.drop : porch(task.porch)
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
    if (task.kind === 'sling') {
      const mill = site(task.from)
      // Leave room for an aircraft parked here the night before.
      const pickup = distance(f, mill) < 5 || distance(f.truck, mill) < 5 ? { ...mill, x: mill.x + 8 } : mill
      f.cargo = generator(pickup, site(task.to))
      continue
    }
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

const seconds = 1.6, sightRadius = 85, sightFloor = 18
function observe(f: WorkingFlight, job: Booking, name: string) {
  const stop = site(name)
  if (distance(f, stop) > sightRadius) return 'approach'
  const height = f.z - stop.z
  if (height > 100) return 'lower'
  if (height < sightFloor) return 'higher'
  if (Math.hypot(f.vx, f.vy) > 21) return 'slower'
  return job.dwell > 0 ? 'watch' : 'start'
}

function taskFor(f: WorkingFlight, id: string) {
  const passenger = f.rider?.person
  return passenger?.profile.id === id ? passenger : f.staff.find((a) => a.profile.id === id)
}

export function atPassengerStop(f: Flight, person: Person) {
  return f.day?.jobs.some(job => {
    const task = order(job)
    return !job.paid && job.aboard && task.kind === 'passenger' && task.client === person.profile.id &&
      !task.sights?.[job.visits] && inRange(person, site(task.to), 19)
  })
}

export function checkJobs(f: WorkingFlight) {
  const { day, kit, rider } = f
  for (const job of day.jobs) {
    if (job.paid) continue
    const task = order(job)
    if (task.kind === 'sling') {
      if (!f.cargo?.delivered) continue
    } else if (task.kind === 'freight') {
      if (kit.place !== 'ground' || kit.transfer || kit.delivered || kit.freight !== task.parcel) continue
      if (task.parcel === 'filters') {
        if (kit.shelf !== filterBench().shelf || !inRange(kit, filterBench(), 0.05)) continue
      } else if (!inRange(kit, dropPoint(task), deliveryRadius)) continue
      kit.delivered = true
    } else {
      const guest = taskFor(f, task.client)
      if (!guest) continue
      if (job.rescue) updateRescue(f, job, guest, dt)
      const riding = rider?.person === guest && rider.mode === 'riding'
      const flying = riding && !rider.truck && !f.grounded && f.pilot.mode === 'seated'
      if (flying || (riding && rider.truck && f.pilot.mode === 'driving' && Math.abs(f.truck.speed) > 0.5))
        job.aboard = true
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
      // The fee is earned only after a trip and both boots have left the vehicle. A flyover or a pilot arriving alone fails.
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
  if (task.kind === 'sling') return f.cargo && (f.cargo.line || distance(f.cargo, f.cargo.to) < 11) ? task.to : task.from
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
  if (task.kind === 'sling') return cargoHint(f, f.cargo!)
  const park = f.grounded && p.mode === 'seated' && f.engine.stage === 'running'
  if (task.kind === 'freight') {
    const target = dropPoint(task)
    const item = parcels[task.parcel].name
    const name = task.parcel === 'relay' ? 'case' : item
    if (task.parcel === 'bolts') {
      if (kit.place === 'ground' && kit.shelf) return 'Collect the green bolt kit inside Pike Hardware · The pickup is free'
      if (kit.place === 'truck') return distance(f.truck, f) < 22
        ? 'Take the kit from the tailgate to a rear cabin door'
        : 'Drive back to the helicopter · The road ends before Box Canyon'
      if (kit.place === 'ground') return distance(kit, target) < 66
        ? 'Move the bolt kit to the foot of the south wall' : 'Collect the bolt kit where you left it'
      if (kit.place === 'hands') {
        const metres = distance(p, target)
        if (metres < 2.7) return 'Set down the bolt kit here'
        if (metres < 66) return 'Foot of the south wall · ' + Math.round(metres) + ' m'
        if (distance(p, f) < 22) return 'Load the kit at a rear cabin door'
        return 'Stow the kit at the tailgate or a rear cabin door'
      }
      if (distance(f, target) > 53 || !f.grounded) return 'Fly to Box Canyon · Land below the south wall'
      return park ? 'Select ground idle before unloading' : 'Unload the bolt kit at a rear cabin door'
    }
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
    const vehicle = pickupVehicle(f, guest)
    if (!vehicle) return 'Bring the pickup or land within 20 m of ' + first
    return 'Walk over to ' + first + (vehicle === 'truck' ? ' and invite them into the pickup' : ' and invite them aboard')
  }
  if (rider.truck) {
    if (rider.mode === 'coming') return 'Leave the right door clear for ' + first
    if (rider.mode === 'boarding') return first + ' is boarding · Use the driver’s door'
    if (rider.mode !== 'riding' || rider.getOut) return 'Give ' + first + ' room to step out'
    if (p.mode !== 'driving') return first + ' is in the pickup · Get in on the left'
    if (job.aboard && !task.sights?.[job.visits] && inRange(f.truck, site(task.to), 14))
      return 'Park and step out to drop off ' + first
    return distance(f.truck, f) < 16
      ? 'Park and step out · ' + first + ' will change to the helicopter'
      : 'Drive ' + first + ' to the helicopter · Park with the right side clear'
  }
  const door = (rider.side > 0 ? 'right' : 'left') + ' rear door'
  if (rider.mode === 'coming' || rider.mode === 'waiting')
    return rider.assist
      ? 'Waiting for ' + first
      : 'Open the ' + door + ' for ' + first + ' · Approach that side'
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

export function waypoint(f: WorkingFlight): Spot & { label: string; bearing?: boolean; height?: number; radius?: number } {
  const { day, kit, pilot, truck } = f
  if (day.dusk !== null) return { ...neighbours.pilot.lot, label: 'Home' }
  if (day.finished != null) return { ...site('Riverside'), label: 'Base' }
  const job = day.jobs[day.selected]
  const task = order(job)
  if (task.kind === 'freight') {
    const target = dropPoint(task)
    if (kit.place === 'ground') {
      if (kit.shelf && !f.rooms?.contains(kit.x, kit.y, kit.z))
        return { ...collection(task.parcel).entrance, label: parcels[task.parcel].label }
      return { x: kit.x, y: kit.y, z: kit.z, height: kit.shelf + 0.38, label: parcels[task.parcel].label }
    }
    if (task.parcel === 'filters' && kit.place === 'hands' && f.rooms?.cut?.lot === task.porch.lot) {
      const bench = filterBench()
      return { ...bench, height: bench.shelf, label: 'Bench' }
    }
    if (task.parcel === 'bolts') {
      if (kit.place === 'truck' && pilot.mode === 'driving') return { x: f.x, y: f.y, z: f.z, height: 3.4, label: 'Heli' }
      if (kit.place === 'hands' && distance(pilot, target) < 66) return { ...target, radius: deliveryRadius, label: 'Wall' }
    }
    const tailgate = { x: truck.x - 2.9 * truck.c, y: truck.y - 2.9 * truck.s, z: truck.z, height: 1.1, label: 'Truck' }
    if (kit.place === 'hands' || pilot.mode === 'driving') {
      if (distance(pilot, target) < 64 || kit.place === 'truck')
        return { ...target, radius: task.parcel === 'filters' ? 0 : deliveryRadius, label: 'Door' }
      if (distance(pilot, truck) < distance(pilot, f) && !(task.parcel === 'bolts' && distance(f, truck) < 22))
        return tailgate
    }
    if (kit.place === 'truck') return tailgate
  } else if (task.kind === 'sling') {
    const q = f.cargo!
    if (!q.line && distance(pilot, q) < 35) return { x: q.x, y: q.y, z: q.z, height: 2.4, label: 'Generator' }
  } else if (f.rider?.person.profile.id === task.client) {
    if (f.rider.truck && pilot.mode !== 'driving')
      return { x: truck.x + 1.5 * truck.s, y: truck.y - 1.5 * truck.c, z: truck.z, label: 'Driver' }
    if (!f.rider.truck && (f.rider.mode !== 'riding' || inRange(f, site(task.to), 17)))
      return { ...handleMark(f, f.rider.side), z: f.z, height: 1.1, label: 'Door' }
  } else {
    const guest = taskFor(f, task.client)
    if (guest && job.rescue && job.rescue.stage !== 'pickup') return rescueGoal(f, job.rescue, guest)
    if (guest && (job.aboard || distance(guest, pilot) < 47 || pilot.mode === 'driving')) {
      return { x: guest.x, y: guest.y, z: guest.z, height: 1.9, label: client(job).name.split(' ')[0] }
    }
  }
  return { x: f.x, y: f.y, z: f.z, height: 3.4, label: 'Heli' }
}

// Follow the same leg as the chart in flight and the same interaction
// as the bearing on foot. A whistle is only a direction, never a fix.
export function jobGoal(f: WorkingFlight, stop: Spot, via?: Spot): Goal | undefined {
  const { pilot, day, cargo } = f
  const job = day.jobs[day.selected]
  if (day.dusk !== null || (job.paid && day.finished == null)) return
  if (pilot.mode === 'seated') {
    if (via) return { site: via, radius: 18, floor: 12 }
    if (!job.paid) {
      const task = order(job)
      if (task.kind === 'sling' && cargo && !cargo.delivered) {
        return cargo.line || !cargo.grounded
          ? { site: cargo.to, radius: dropRadius }
          : { site: cargo, radius: rigRadius, floor: rigFloor }
      }
      if (task.kind === 'passenger' && f.rider?.person.profile.id === task.client && task.sights?.[job.visits])
        return { site: stop, radius: sightRadius, floor: sightFloor }
    }
    return { site: stop, radius: 6, terrain: stop === summitFix || stop === northBank ? f.ground : undefined }
  }
  if ((pilot.mode !== 'walking' && pilot.mode !== 'driving') || pilot.rappel || f.kit.transfer || f.hose.place !== 'pump') return
  const point = waypoint(f)
  if (!point.label || point.bearing) return
  if (f.rooms?.showing) {
    if (job.rescue && f.rooms.cut?.lot === riverside.surgery.lot && job.rescue.stage === 'ward')
      return { site: treatmentCot, radius: 0, floor: 0.7 }
    if (!f.rooms.contains(point.x, point.y, point.z)) return
  }
  return { site: point, radius: point.radius ?? 0, floor: point.height }
}
