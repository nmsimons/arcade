import dialogue from './gameDialogue.ts'
import { activeCall, pending, pins } from './daybook.ts'
import { serviceDue } from './extraWork.ts'
import { client, destination, jobSites, order } from './jobs.ts'
import { riderFor } from './boarding.ts'
import type { WorkingFlight } from './workingDay.ts'

// Describe the *place*, from any approach. The bearing is only given on
// request so a familiar run needn't turn into chasing a compass needle.
const directions: Record<string, string | null> = {
  Riverside: dialogue.incidental.kitRiverside,
  'Mill yard': dialogue.incidental.kitMillYard,
  'East field': dialogue.incidental.kitEastField,
  'Fire lookout': dialogue.incidental.kitFireLookout,
  Stockyard: dialogue.incidental.kitStockyard,
  // Kit shows Jason the green on their first flight. Keep it eligible
  // for local knowledge without giving it a spoken clue on later jobs.
  'Town green': null,
  'Dam works': dialogue.incidental.kitDamWorks,
  'Logging camp': dialogue.incidental.kitLoggingCamp,
  'South muster': dialogue.incidental.kitSouthMuster,
  'Canyon camp': dialogue.incidental.kitCanyonCamp,
  'Lake shore': dialogue.incidental.kitLakeShore,
  'Freight depot': dialogue.incidental.kitFreightDepot,
  'Box Canyon': dialogue.incidental.kitBoxCanyon,
  'South cove': dialogue.incidental.kitSouthCove,
  'Spruce hollow': dialogue.incidental.kitSpruceHollow,
  'Fox ridge': dialogue.incidental.kitFoxRidge,
  'Granite crown': dialogue.incidental.kitGraniteCrown,
  'Lost Timber': dialogue.incidental.kitLostTimber,
  'Mail train': dialogue.incidental.kitMailTrain,
  Trestle: dialogue.incidental.kitTrestle,
  'Hot springs': dialogue.incidental.kitHotSprings,
  'Steaming pools': dialogue.incidental.kitSteamingPools,
  'North bank': dialogue.incidental.kitNorthBank,
}

export function directionsFor(f: WorkingFlight) {
  const { day } = f
  const job = day.jobs[day.selected]
  if (!job || job.offer || !pending(job) || job.rescue || job.terms?.line ||
      activeCall(day) || serviceDue(day) || order(job).kind === 'sling') return
  const name = destination(f, job)
  const site = jobSites().find(s => s.name === name)
  if (!site || directions[name] === undefined) return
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
  if (f.day.shift.landmarks && leg.clue && !leg.sight && job.clue?.place !== leg.site.name)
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
  if (!leg?.clue) return
  const { x, y } = f.pilot.mode === 'seated' ? f : f.pilot
  const dx = leg.site.x - x, dy = leg.site.y - y
  const range = Math.round(Math.hypot(dx, dy) / 10) * 10
  const compass = ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast']
  const bearing = compass[(Math.round(Math.atan2(dy, dx) * 4 / Math.PI) + 8) % 8]
  return 'Kit · ' + (range < 40 ? dialogue.incidental.kitNearby : range + ' m ' + bearing + '.') + ' ' + leg.clue
}

export function landmarkHint(f: WorkingFlight, pad: boolean) {
  if (!f.day.shift?.landmarks || f.grounded || f.pilot.mode !== 'seated') return
  const leg = directionsFor(f)
  // A tour has its own request, corrections and window cues.
  if (!leg?.clue || leg.sight || !enRoute(f, leg.site)) return
  if (leg.job.clue?.place === leg.site.name && f.time > leg.job.clue.until) return
  return leg.voice + ' · ' + leg.clue + ' · Hold ' + (pad ? 'X / □' : 'C') + ' for chart'
}
