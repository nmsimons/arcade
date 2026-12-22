// Shared by the game, the local story editor and its single-file save
// endpoint. Keep this layer independent of the renderer and the DOM.
import type { Injury } from '../injury.ts'
import type { Activity } from './stations.ts'

export type RescueType = 'medevac' | 'woods' | 'cliff' | 'pier' | 'cove'
export type Choice = {
  id: string
  prompt: string
  answer: string
  recall: string
  replies?: Choice[]
}
export type Scene = { person: string; title: string; opening: string; choices: Choice[] }
export const periods = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' }
export type Period = keyof typeof periods
export type Moment = { note: string; scene?: string; steps?: Activity[] }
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
export type Mission = {
  type: 'ride' | 'tour' | 'freight' | 'sling' | RescueType
  title: string
  client: string
  from: string
  to: string
  weather?: keyof typeof winds
  contacts?: Contact[]
  request: string
  before: string
  after: string
  parcel?: 'relay' | 'shears' | 'bolts' | 'filters'
  plan?: string
  arrival?: string
  waitingPose?: 'read' | 'watch'
  arrivalPose?: 'read' | 'watch'
  side?: -1 | 1
  sights?: string[]
  injury?: Injury
  clue?: string
}

export type Phase = 'open' | 'paid' | 'waiting' | 'collected' | 'search' | 'found' | 'sight' | 'toured' | 'aboard'
export type Transport = 'truck' | 'helicopter'
export type Trigger = {
  day?: number
  mission?: string
  phase?: Phase
  transport?: Transport
  whistle?: true
  completed?: string
  heard?: string[]
}
export type StoryEvent = {
  id: string
  title: string
  when: Trigger
} & (
  | { effect: 'scene'; scene: string }
  | { effect: 'opening'; scene: string; line: string }
  | { effect: 'question'; scene: string; question: Choice }
  | { effect: 'request'; target: string; line: string }
)
export type Story = {
  version: 2
  days: StoryDay[]
  cast: Record<string, { note: string; scene: string; routine?: Partial<Record<Period, Activity[]>> }>
  missions: Record<string, Mission>
  scenes: Record<string, Scene>
  events: StoryEvent[]
}

// Old drafts and accepted fares used a separate hospital landing.
// Change only surveyed stops, leaving the author's dialogue intact.
const oldPad = 'Riverside hospital'
function usesOldPad(m: Mission) {
  return m?.from === oldPad || m?.to === oldPad || (Array.isArray(m?.sights) && m.sights.includes(oldPad))
}
export function migrateLanding(m: Mission) {
  if (m.from === oldPad) m.from = 'Riverside'
  if (m.to === oldPad) m.to = 'Riverside'
  if (Array.isArray(m.sights)) m.sights = m.sights.map(stop => stop === oldPad ? 'Riverside' : stop)
}

// A tab may still have an unsaved v1 draft. Carry its authored work
// forward with the original radio timing. The old fee is now a quote.
export function migrateStory(value: unknown) {
  const b = value as Story
  const version = (value as { version?: number })?.version
  if ((version !== 1 && version !== 2) || !Array.isArray(b.days) || !b.missions) return value
  if (version === 2 && !Object.values(b.missions).some(usesOldPad)) return value
  const copy = structuredClone(b)
  for (const m of Object.values(copy.missions)) if (usesOldPad(m)) migrateLanding(m)
  if (version === 2) return copy
  copy.version = 2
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
  return copy
}

export type Section = 'days' | 'cast' | 'missions' | 'scenes' | 'events'
export type Selection = { section: Section; id: string; timeline?: string; period?: Period }
export type Problem = Selection & { message: string }

// A booking can be reassigned or given new dialogue. Its radio message
// always travels with the booking, independently of the speaker's script.
export function eventScene(book: Story, e: StoryEvent) {
  if (e.effect !== 'request') return e.scene
  const job = book.missions[e.target]
  return e.when.mission === e.target && e.when.phase === 'paid' ? job.after : job.before
}

export const places = [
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
]
// A player can still improvise a transfer. These sites have no road in.
export const offRoad = new Set([
  'Fire lookout',
  'Lake shore',
  'South cove',
  'Box Canyon',
  'Granite crown',
  'North bank',
])
export const kinds = {
  ride: 'Passenger',
  tour: 'Sightseeing',
  freight: 'Delivery',
  sling: 'Sling load',
  medevac: 'Medical evacuation',
  woods: 'Forest search',
  cliff: 'Cliff rescue',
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
}
// Concrete rescue staging, handover and the sling-load training circle
// need physical fixtures. A free passenger route can use any surveyed site.
export const fixedRoutes = {
  sling: { from: 'Mill yard', to: 'Logging camp' },
  medevac: { from: 'South muster', to: 'Riverside' },
  woods: { from: 'Logging camp', to: 'Riverside' },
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

export function passenger(m: Mission) {
  return m.type === 'ride' || m.type === 'tour'
}
export function meetsAtLanding(m: Mission) {
  return passenger(m) || m.type === 'medevac'
}
export function canTravel(type: Mission['type'], phase?: Phase) {
  return type !== 'sling' && phase !== 'waiting' && phase !== 'search'
}

export const phaseLabels: Record<Phase, string> = {
  open: 'On the board',
  paid: 'Finished today',
  waiting: 'Waiting for collection',
  collected: 'Collected',
  search: 'Still missing',
  found: 'Found',
  sight: 'Partway through tour',
  toured: 'All sights seen',
  aboard: 'Trip started',
}

export function phases(type: Mission['type']): Phase[] {
  const common: Phase[] = ['open', 'paid']
  if (isRescue(type)) return [...common, 'search', 'found']
  switch (type) {
    case 'freight':
      return [...common, 'waiting', 'collected']
    case 'tour':
      return [...common, 'aboard', 'sight', 'toured']
    case 'ride':
      return [...common, 'aboard']
    default:
      return common
  }
}
export function chooseIn(choices: Choice[], id: string): Choice | undefined {
  for (const c of choices) {
    if (c.id === id) return c
    const child = c.replies && chooseIn(c.replies, id)
    if (child) return child
  }
}
