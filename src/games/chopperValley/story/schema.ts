// Shared by the game, the local story editor and its single-file save
// endpoint. Keep this layer independent of the renderer and the DOM.
import { searchAreas } from '../backcountry.ts'
import type { Injury } from '../injury.ts'
import type { Activity } from './stations.ts'

export type RescueType = 'medevac' | 'sar' | 'woods' | 'cliff' | 'pier' | 'cove' | 'mine'
export const periods = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' }
export type Period = keyof typeof periods
export type Moment = { note: string; steps?: Activity[] }
export type PersonalDay = Partial<Record<Period, Moment>>
export type Call =
  | { id: string; when: 'check-in' }
  | { id: string; when: 'delay'; seconds: number }
  | { id: string; when: 'accepted' | 'completed'; after: string }
  | { id: string; when: 'either'; seconds: number; after: string }
export type StoryDay = {
  title: string
  note: string
  jobs: string[]
  calls?: Call[]
  lives?: Record<string, PersonalDay>
}
export const winds = { calm: 0, breeze: 2, windy: 4 }
export const forecasts = { calm: 'Fair', breeze: 'West wind · 2 m/s', windy: 'West wind · 4 m/s' }
export const roles = { caller: 'Caller', sender: 'Sender', receiver: 'Receiver', witness: 'Witness', crew: 'Crew' }
export type Contact = { person: string; role: keyof typeof roles }
export function dayMissions(day: StoryDay) {
  return [...day.jobs, ...(day.calls ?? []).map((c) => c.id)]
}
// A later brief can follow a completed job and an optional visit to
// its client after payment. Neither condition specifies a reaction.
export type AlternateBrief = { after: string; visit?: boolean; request: string }
export type Mission = {
  type: 'ride' | 'tour' | 'freight' | 'sling' | RescueType
  title: string
  client: string
  // The client and their guests share a route, invitation and payment.
  companions?: string[]
  // A client can book a flight even when both landings have road access.
  helicopter?: true
  // Seasonal utility charters share the normal invitation and return flight.
  line?: 'patrol' | 'marker' | 'connection'
  // Special summer work travels with the saved offer and its quote.
  pass?: 'birthday' | 'ridge' | 'crossing' | 'channel' | 'smoke'
  // A passenger who gets off for a visit before the sightseeing leg.
  stopover?: 'Lost Timber'
  lift?: 'return' | 'deck' | 'timber'
  // A ride offered at a handoff only while the pilot is still there.
  hitch?: true
  // Breakfast for the footbridge crew can arrive on either side.
  eitherBank?: true
  from: string
  to: string
  weather?: keyof typeof winds
  contacts?: Contact[]
  request: string
  completion?: string
  briefs?: AlternateBrief[]
  parcel?: 'relay' | 'shears' | 'bolts' | 'filters'
  plan?: string
  arrival?: string
  waitingPose?: 'read' | 'watch' | 'pour'
  arrivalPose?: 'read' | 'watch'
  side?: -1 | 1
  sights?: string[]
  injury?: Injury
  clue?: string
}

export type Transport = 'truck' | 'helicopter'
// A summer edition uses a separate identity for each return trip. The
// original booking ID still drives the simulation and old saves.
export type Edition = {
  originals: Record<string, string>
  dates: Record<string, number>
  alternatives: Record<string, { date: number; replaces?: string }>
  nights: Record<number, string>
  titles: number[]
  notes: number[]
  schedules: number[]
  fields: Record<string, (keyof Mission)[]>
  routines: Record<string, Period[]>
  stops: Record<number, Record<string, Period[]>>
}
export type Story = {
  conversations?: import('./conversations.ts').Conversations
  summer?: Story
  edition?: Edition
  dialogue?: Record<string, Record<string, string>>
  version: 3
  days: StoryDay[]
  cast: Record<string, { note: string; routine?: Partial<Record<Period, Activity[]>> }>
  missions: Record<string, Mission>
}

// Old drafts and accepted fares used a separate hospital landing.
// Change only surveyed stops, leaving agreed fares and destinations intact.
const oldPad = 'Riverside hospital'
function usesOldPad(m: Mission) {
  return m?.from === oldPad || m?.to === oldPad || (Array.isArray(m?.sights) && m.sights.includes(oldPad))
}
export function migrateLanding(m: Mission) {
  if (m.from === oldPad) m.from = 'Riverside'
  if (m.to === oldPad) m.to = 'Riverside'
  if (Array.isArray(m.sights)) m.sights = m.sights.map(stop => stop === oldPad ? 'Riverside' : stop)
}

// Preserve the dispatch plan, personal routines and later mission briefs
// from older stories. Scripted exchanges no longer belong to a mission.
type OldEvent = {
  effect: string
  target: string
  line: string
  when?: { completed?: string; heard?: string[]; met?: string[] }
}
export function migrateStory(value: unknown) {
  const b = value as Story
  const version = (value as { version?: number })?.version
  if (![1, 2, 3].includes(version ?? 0) || !Array.isArray(b.days) || !b.missions) return value
  if (version === 3 && !('scenes' in b) && !Object.values(b.missions).some(usesOldPad)) return value
  const copy = structuredClone(b)
  for (const m of Object.values(copy.missions)) if (usesOldPad(m)) migrateLanding(m)
  if (version === 3 && !('scenes' in b)) return copy
  if (version === 1) {
    for (const m of Object.values(copy.missions)) if (m && typeof m === 'object') Reflect.deleteProperty(m, 'fare')
    for (const day of copy.days) {
      if (!Array.isArray(day?.jobs)) continue
      const calls = day.jobs.filter((id) => isRescue(copy.missions[id]?.type))
      if (!calls.length) continue
      day.jobs = day.jobs.filter((id) => !calls.includes(id))
      day.calls = calls.map((id) =>
        day.jobs.length ? { id, when: 'either', seconds: 45, after: day.jobs[0] } : { id, when: 'check-in' },
      )
    }
  }
  copy.version = 3
  const remove = (part: object, key: string) => {
    if (part && typeof part === 'object') Reflect.deleteProperty(part, key)
  }
  for (const m of Object.values(copy.missions)) {
    remove(m, 'before')
    remove(m, 'after')
  }
  for (const person of Object.values(copy.cast ?? {})) remove(person, 'scene')
  for (const day of copy.days)
    for (const plan of Object.values(day?.lives ?? {}))
      for (const part of Object.values(plan ?? {})) remove(part, 'scene')
  const events = (copy as Story & { events?: OldEvent[] }).events
  if (Array.isArray(events)) for (const event of events) {
    const after = event?.when?.completed
    if (event?.effect !== 'request' || !after || !Object.hasOwn(copy.missions, event.target)) continue
    const visit = !!(event.when?.heard?.length || event.when?.met?.length)
    const mission = copy.missions[event.target]
    if (mission && typeof mission === 'object')
      (mission.briefs ??= []).push({ after, ...(visit && { visit }), request: event.line })
  }
  remove(copy, 'scenes')
  remove(copy, 'events')
  return copy
}

export type Section = 'days' | 'cast' | 'missions' | 'dialogue'
export type Selection = { section: Section; id: string; timeline?: string; period?: Period }
export type Problem = Selection & { message: string }

export const landings = [
  'Riverside',
  'Mill yard',
  'East field',
  'Fire lookout',
  'Stockyard',
  'Town green',
  'Dam works',
  'Logging camp',
  'South muster',
  'Canyon camp',
  'Lake shore',
  'Freight depot',
  'Box Canyon',
  'South cove',
  'Granite crown',
  'North bank',
  'Spruce hollow',
  'Fox ridge',
  'Lost Timber',
  'Hot springs',
]
export const places = [...landings, 'Mail train', 'Trestle', 'Steaming pools', ...searchAreas.map(area => area.name)]
// Road access, quotes and dispatch instructions use the same survey.
// Dam works is on the road below the spillway. Both shores are above it.
export const remoteLandings = {
  'Lake shore': 60,
  'South cove': 60,
  'Fire lookout': 55,
  'Box Canyon': 65,
  'Granite crown': 90,
  'North bank': 75,
  'Spruce hollow': 70,
  'Fox ridge': 70,
  'Lost Timber': 90,
  'Hot springs': 90,
}
export const offRoad = new Set([...Object.keys(remoteLandings), ...searchAreas.map(area => area.name)])

// A booking has one service, independent of how the pilot reaches it.
// A remote flight permits an SUV transfer. A charter starts at the helicopter.
export function serviceFor(m: Mission) {
  if (isRescue(m.type)) return 'rescue'
  if (m.type === 'tour' || m.type === 'sling' || offRoad.has(m.from) || offRoad.has(m.to)) return 'flight'
  return m.helicopter ? 'charter' : 'local'
}

export function travelLabel(m: Mission) {
  return {
    rescue: undefined,
    charter: 'Helicopter only',
    flight: 'Helicopter required',
    local: 'SUV or helicopter',
  }[serviceFor(m)]
}

export const kinds = {
  ride: 'Passenger',
  tour: 'Sightseeing',
  freight: 'Delivery',
  sling: 'Sling load',
  medevac: 'Medical evacuation',
  sar: 'Search and rescue',
  woods: 'Forest search',
  cliff: 'Cliff rescue',
  mine: 'Mine rescue',
  pier: 'Fishing pier rescue',
  cove: 'South cove rescue',
}
// Default routes for new deliveries. The crate, collection counter and
// handoff are independent once the writer opens the job.
export const consignments = {
  relay: ['Riverside', 'Dam works', 'Yellow case'],
  shears: ['Town green', 'South muster', 'Red toolbox'],
  bolts: ['Town green', 'Box Canyon', 'Bolt kit'],
  filters: ['Freight depot', 'Logging camp', 'Filter carton'],
}
export const collectionPoints = {
  Riverside: 'Riverside · Dispatch bench',
  'Town green': 'Town green · Pike Hardware',
  'Freight depot': 'Freight depot · Receiving',
}
export const handoffs = {
  'Dam works': 'Dam works · Hydro porch',
  'South muster': 'South muster · Shearing shed',
  'Logging camp': 'Logging camp · Kitchen bench',
  'Box Canyon': 'Box Canyon · South wall',
  'Fire lookout': 'Fire lookout · Foot of ladder',
  'Lake shore': 'Lake shore · East cottage',
  'South cove': 'South cove · Cabin',
  'Spruce hollow': 'Spruce hollow · Tent',
  'Fox ridge': 'Fox ridge · Trail sign',
}
// Concrete rescue staging, handover and the sling-load training circle
// need physical fixtures. A free passenger route can use any surveyed site.
export const fixedRoutes = {
  sling: { from: 'Mill yard', to: 'Logging camp' },
  medevac: { from: 'South muster', to: 'Riverside' },
  sar: { from: searchAreas[0].name, to: 'Riverside' },
  woods: { from: 'Logging camp', to: 'Riverside' },
  mine: { from: 'Box Canyon', to: 'Riverside' },
  cliff: { from: 'North bank', to: 'Riverside' },
  pier: { from: 'Canyon camp', to: 'Riverside' },
  cove: { from: 'South cove', to: 'Riverside' },
}

export function isRescue(type: Mission['type']): type is RescueType {
  return type !== 'sling' && Object.hasOwn(fixedRoutes, type)
}

// Sal meets uninjured arrivals outside. Injured arrivals also need Anita
// waiting in Treatment. Neither can be out on that same rescue.
export function treating(m: Pick<Mission, 'type' | 'injury'>, id: string) {
  return isRescue(m.type) && (id === 'sal' || (!!m.injury && id === 'anita'))
}

export function party(m: Pick<Mission, 'client' | 'companions'>) {
  return Array.isArray(m.companions) ? [m.client, ...m.companions] : [m.client]
}

export function partyNames(names: string[]) {
  return names.length === 1 ? names[0] : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]
}

export function passenger(m: Mission) {
  return m.type === 'ride' || m.type === 'tour'
}
export function meetsAtLanding(m: Mission) {
  return passenger(m) || m.type === 'medevac'
}
