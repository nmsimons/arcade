import { activeCall, pending, pins } from './daybook.ts'
import { serviceDue } from './extraWork.ts'
import { client, destination, jobSites, order } from './jobs.ts'
import { riderFor } from './boarding.ts'
import type { WorkingFlight } from './workingDay.ts'

// Describe the *place*, from any approach. The bearing is only given on
// request so a familiar run needn't turn into chasing a compass needle.
const directions: Record<string, string> = {
  Riverside: 'The pad between Dispatch and the hospital.',
  'Mill yard': 'Log stacks on the north bank. Look for the crane.',
  'East field': 'The first pasture east of Dispatch, south of the river.',
  'Fire lookout': 'The tall tower on the hill west of the mill.',
  Stockyard: 'Follow the road south from Dispatch to the pens.',
  'Town green': 'East of Pike Hardware, just north of Main Street.',
  'Dam works': 'Find the spillway. You want the works on the low side.',
  'Logging camp': 'Take the haul road north from the mill to the log piles.',
  'South muster': 'On the tunnel road, one field north of the freight depot.',
  'Canyon camp': 'Upstream of the rapids, just west of the camp office.',
  'Lake shore': 'Look for the row of cottages on the north shore.',
  'Freight depot': 'Four markers by the loading dock on the tunnel road.',
  'Box Canyon': 'Follow the rapids east to the footbridge.',
  'South cove': 'The cabin on the far southwest shore of the lake.',
  'Spruce hollow': 'Orange tent in the northwest woods. Clearing just east.',
  'Fox ridge': 'The foot of the switchbacks northeast of town.',
  'Granite crown': 'The high rock just north of the canyon footbridge.',
  'Lost Timber': 'Land in the meadow north of the old station.',
  'Mail train': 'Through the snow pass. Look for the engine by the station.',
  Trestle: 'Follow the rails west over the ravine.',
  'Hot springs': 'Find the bathhouse beside the steaming pools below the trestle.',
  'Steaming pools': 'Look for steam below the west end of the trestle.',
  'North bank': 'The clearing across the footbridge from Box Canyon.',
}

export function directionsFor(f: WorkingFlight) {
  const { day } = f
  const job = day.jobs[day.selected]
  if (!job || job.offer || !pending(job) || job.rescue || job.terms?.line ||
      activeCall(day) || serviceDue(day) || order(job).kind === 'sling') return
  const name = destination(f, job)
  const site = jobSites().find(s => s.name === name)
  if (!site || !directions[name]) return
  const task = order(job)
  const aboard = task.kind === 'passenger' && riderFor(f, task.client)?.mode === 'riding'
  const sight = !!(aboard && task.sights?.[job.visits] === name)
  return { job, site, clue: directions[name], sight, voice: aboard ? client(job).name.split(' ')[0] : 'Kit' }
}

const approach = 115
const enRoute = (f: WorkingFlight, site: { x: number; y: number }) => Math.hypot(f.x - site.x, f.y - site.y) >= approach

// Remember whether the route was on screen for any part of a flight. The
// last approach is always marked, so it can't cost the pilot a tip.
export function noteDirections(f: WorkingFlight) {
  const job = f.day.jobs[f.day.selected]
  if (!f.day.shift || !job || f.grounded || f.pilot.mode !== 'seated') return
  const leg = directionsFor(f)
  if (!leg || !enRoute(f, leg.site)) return
  if (f.day.shift.landmarks && !leg.sight && job.clue?.place !== leg.site.name)
    job.clue = { place: leg.site.name, until: f.time + 6 }
  // Special assignments and concurrent bookings keep their existing fares.
  if (job.guide === 'route' || job.terms?.pass || job.terms?.eitherBank) return
  job.guide = f.day.shift.landmarks && !pins(f.day) ? 'landmarks' : 'route'
}

// Marker visibility must survive quiet stretches, special passenger views
// and a second booking. Only a real landing gets a final approach marker.
export function unmarkedFlight(f: WorkingFlight) {
  if (!f.day.shift?.landmarks || f.pilot.mode !== 'seated') return false
  const leg = directionsFor(f)
  return !!leg && (leg.sight || enRoute(f, leg.site))
}

export function repeatDirections(f: WorkingFlight) {
  const leg = directionsFor(f)
  if (!leg) return
  const { x, y } = f.pilot.mode === 'seated' ? f : f.pilot
  const dx = leg.site.x - x, dy = leg.site.y - y
  const range = Math.round(Math.hypot(dx, dy) / 10) * 10
  const compass = ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast']
  const bearing = compass[(Math.round(Math.atan2(dy, dx) * 4 / Math.PI) + 8) % 8]
  return 'Kit · ' + (range < 40 ? 'You’re right there.' : range + ' m ' + bearing + '.') + ' ' + leg.clue
}

export function landmarkHint(f: WorkingFlight, pad: boolean) {
  if (!f.day.shift?.landmarks || f.grounded || f.pilot.mode !== 'seated') return
  const leg = directionsFor(f)
  // A tour has its own request, corrections and window cues.
  if (!leg || leg.sight || !enRoute(f, leg.site)) return
  if (leg.job.clue?.place === leg.site.name && f.time > leg.job.clue.until) return
  return leg.voice + ' · ' + leg.clue + ' · Hold ' + (pad ? 'X / □' : 'C') + ' for chart'
}
