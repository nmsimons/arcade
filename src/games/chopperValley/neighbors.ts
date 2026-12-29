import { worldPoint } from './buildings/axes.ts'
import { walkAt } from './buildings/walking.ts'
import { favors, type Favor } from './community.ts'
import { stationPoint } from './commute.ts'
import { activeCall, focusJob, notify, resumeJob, wakeTime, type Day } from './daybook.ts'
import { canPractise, inCharge, volunteer } from './extraWork.ts'
import type { Flight } from './flight.ts'
import { homeLot } from './home.ts'
import { millClosed } from './millStation.ts'
import { gifts, reputation, type Gift } from './reputation.ts'
import { roadStops } from './roadStops.ts'
import { limited } from './season.ts'
import { pads } from './valley.ts'
import type { WorkingFlight } from './workingDay.ts'

export const errands = {
  proof: { who: 'Martin', name: 'The second printing',
    note: 'I’ve fixed the map in the window. It’s the ones in people’s pockets I’m worried about. Could you get me a picture of the approach?' },
  batch: { who: 'June', name: 'The early batch',
    note: 'The hotel wants breakfast before I open. Help me get these over there and I’ll start the crew’s bread.' },
  rack: { who: 'Leon', name: 'Beds for winter',
    note: 'Lucia’s thinking of a roof at camp. Could you stack a trial rack for me? I need to see how the lengths work out.' },
  boxes: { who: 'Martin', name: 'Two boxes of maps',
    note: 'One box for Val and one for Lucia. You can take them in your SUV if you’re headed that way.' },
  crate: { who: 'June', name: 'Special delivery',
    note: 'Receiving has my oven. Can you bring the crate in your SUV? Martin’s coming over to connect it.' },
} as const

export function openErrands(day: Day): Favor[] {
  const s = day.morning.season!, w = favors(day), t = s.town
  const tasks: Favor[] = []
  // The van visits in two days. Keep those deliveries ahead of open-ended errands.
  if (t?.builds.maps && !t.builds.maps.opened && w.boxes !== 'delivered') tasks.push('boxes')
  if (t?.builds.oven && !t.builds.oven.opened && w.crate !== 'delivered') tasks.push('crate')
  if (day.morning.number >= 25 && w.map !== 'corrected') tasks.push('proof')
  if (t?.breakfasts && w.rolls !== 'delivered') tasks.push('batch')
  if (reputation(s) >= 50 && !w.sample) tasks.push('rack')
  return tasks
}

export function favorBlock(f: WorkingFlight, id: Favor) {
  if (f.day.dusk !== null) return 'Back in the morning'
  if (activeCall(f.day)) return 'Rescue in progress'
  if (f.day.shift?.orders.active) return 'Finish or release your extra work'
  if (inCharge(f)) return 'Finish the delivery first'
  if (!canPractise(f)) return 'Off duty during service or recovery'
  if (id === 'proof' && !favors(f.day).map && limited(f.day)) return 'Clear the Dispatch tab first'
  if (id === 'rack' && millClosed(f)) return 'Mill closed'
}

export function followNeighbor(f: WorkingFlight, id: Favor | 'pause') {
  const day = f.day, shift = day.shift!
  if (id === 'pause') {
    if (!shift.favor || shift.orders.active) return false
    delete shift.favor
    resumeJob(day)
    return true
  }
  if (!openErrands(day).includes(id) || favorBlock(f, id)) return false
  if (id === 'rack' && !volunteer(f, 'rack')) return false
  if (id === 'proof' && !favors(day).map && !volunteer(f, 'approach')) return false
  if (shift.bread) shift.bread.paused = true
  shift.favor = id
  focusJob(day, -1)
  notify(day, f.time, errands[id].who + ' · ' + favorTask(day, id))
  return true
}

const stops = {
  print: ['customer', 'Town green', 'Pike Hardware', 'Give Martin the print'],
  packed: ['pastry', 'Town green', 'June’s Bakery', 'Pick up the rolls'],
  rolls: ['checkIn', 'Town green', 'Switchback Hotel', 'Deliver breakfast'],
  load: ['customer', 'Town green', 'Pike Hardware', 'Load the maps'],
  val: ['checkIn', 'Town green', 'Switchback Hotel', 'Leave Val’s box'],
  lucia: ['signIn', 'Canyon camp', 'Camp office', 'Leave Lucia’s box'],
  pickup: ['counter', 'Freight depot', 'Receiving', 'Load the oven'],
  oven: ['pastry', 'Town green', 'June’s Bakery', 'Bring June the oven'],
} as const
function nextStop(day: Day, id: Favor) {
  const w = favors(day)
  switch (id) {
    case 'proof': return w.map === 'proof' ? 'print' : undefined
    case 'batch': return w.rolls ? 'rolls' : 'packed'
    case 'boxes': return w.boxes === 'hotel' ? 'lucia' : w.boxes ? 'val' : 'load'
    case 'crate': return w.crate ? 'oven' : 'pickup'
  }
}

export function favorTask(day: Day, id: Favor) {
  const stop = nextStop(day, id)
  if (!stop) return id === 'rack' ? 'Stack one rack at Cole Timber' : 'Photograph North bank from 52 m above'
  const [, , label, action] = stops[stop]
  return label + ' · ' + action + (id === 'boxes' || id === 'crate' ? ' by SUV' : '')
}

export function neighborStop(f: Flight) {
  const day = f.day, id = day?.shift?.favor
  if (!day || !id || day.dusk !== null || day.shift!.orders.active || activeCall(day) || inCharge(f) ||
      day.selected >= 0 && day.finished === null && !day.jobs[day.selected]?.paid) return
  const stop = nextStop(day, id)
  if (!stop) return
  const [station, pad, label, task] = stops[stop]
  const point = stationPoint(station), lot = point.lot!
  const road = pad === 'Town green' ? { x: point.x, y: stop === 'val' ? 124 : 116, z: 0 } : roadStops[pad]
  const driving = id === 'boxes' || id === 'crate'
  const atCurb = Math.abs(f.truck.speed) < .4 && Math.hypot(f.truck.x - road.x, f.truck.y - road.y) < 18
  return { stop, point, road, lot, label, pad, task, parked: !driving || atCurb, driving, atCurb }
}

export function neighborMark(f: WorkingFlight) {
  const destination = neighborStop(f)
  if (!destination) return
  const { label, pad, point, road, lot, parked } = destination
  const guide = { pad, label, favour: true }
  if (f.pilot.mode === 'seated' && parked)
    return { ...guide, ...pads.find(site => site.name === pad)!, label: pad, radius: 7 }
  if (f.pilot.mode === 'driving') return { ...guide, ...road, radius: 7, vehicles: 'truck' as const }
  if (!parked) return { ...guide, x: f.truck.x, y: f.truck.y, z: f.truck.z, label: 'SUV', vehicles: 'truck' as const }
  if (f.rooms?.cut?.lot === lot) return { ...guide, ...point, label: destination.task, radius: 1.7 }
  const entry = walkAt(lot, f.day)(0).floor.doors.find(d => d.outside && d.y > 0)!
  return { ...guide, ...worldPoint(lot, entry.x, entry.y), z: lot.z, door: lot }
}

function onFoot(f: Flight) {
  const p = f.pilot
  return f.time >= wakeTime && p.mode === 'walking' && p.travel.mode === 'ground' &&
    !f.crash && !f.fall && !f.workout && !f.conversation && !f.pepper?.pet && !f.ball?.play &&
    f.ball?.place !== 'hand' && f.kit.place !== 'hands' && f.hose.place === 'pump' && !f.hose.transfer
}

function handoff(f: Flight) {
  if (!f.day?.shift?.favor || !onFoot(f)) return
  const dest = neighborStop(f)
  if (!dest?.parked || f.rooms?.cut?.lot !== dest.lot) return
  const { x, y, z } = dest.point, p = f.pilot
  if (Math.hypot(x - p.x, y - p.y, z - p.z) < 2) return dest
}
export const neighborPrompt = (f: Flight) => handoff(f)?.task
export function carryingRolls(f: Flight) {
  return f.day?.shift?.favor === 'batch' && onFoot(f) && neighborStop(f)?.stop === 'rolls'
}

export function handleNeighbor(f: WorkingFlight) {
  const dest = handoff(f)
  if (!dest) return false
  const day = f.day, shift = day.shift!
  const done = (message: string) => {
    delete shift.favor
    resumeJob(day)
    notify(day, f.time, message)
  }
  const work = shift.favors = { ...shift.favors }
  switch (dest.stop) {
    case 'print':
      work.map = 'corrected'
      done('Martin · I’ll put this slip in every copy. Lucia’s pinning one up at camp.')
      break
    case 'packed':
      work.rolls = 'packed'
      notify(day, f.time, 'June · Across the street to Val at the hotel. Mind the butter.')
      break
    case 'rolls':
      work.rolls = 'delivered'
      done('Val · Still warm! Tell June to check the numbers in tonight’s book.')
      break
    case 'load':
      work.boxes = 'loaded'
      notify(day, f.time, 'Boxes in the SUV · Across the street to Val, then out to Canyon camp.')
      break
    case 'val':
      work.boxes = 'hotel'
      notify(day, f.time, 'Val · I’ve cleared a spot on the desk. Lucia’s box goes to the camp office.')
      break
    case 'lucia':
      work.boxes = 'delivered'
      done('Lucia · Got them. I’ll have one folded for your cockpit by morning.')
      break
    case 'pickup':
      work.crate = 'loaded'
      notify(day, f.time, 'Oven secured · Park the SUV outside June’s Bakery on Main Street.')
      break
    case 'oven':
      work.crate = 'delivered'
      done('June · Martin’s got the fittings. Come see us in the morning.')
  }
  return true
}

export function canDisplay(f: WorkingFlight) {
  return f.pilot.mode === 'walking' && f.rooms?.cut?.lot === homeLot(f.day) && !activeCall(f.day)
}
export function displayGift(f: WorkingFlight, id: Gift) {
  const day = f.day, shift = day.shift!, shown = favors(day).displayed ?? []
  if (!Object.hasOwn(gifts, id) || !day.morning.season?.town?.gifts[id] || !canDisplay(f) || shown.includes(id)) return false
  shift.favors = { ...shift.favors, displayed: [...shown, id] }
  notify(day, f.time, gifts[id].name + ' · A gift from ' + gifts[id].from)
  return true
}
