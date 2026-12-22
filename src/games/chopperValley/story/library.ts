import { people } from '../residents.ts'
import {
  consignments,
  dayMissions,
  eventScene,
  fixedRoutes,
  isRescue,
  kinds,
  phaseLabels,
  treating,
} from './schema.ts'
import type { Choice, Mission, Scene, Section, Selection, Story, StoryEvent } from './schema.ts'

export const profiles = Object.fromEntries(people.map((p) => [p.id, p]))
export const names = Object.fromEntries(
  [...people].sort((a, b) => a.name.localeCompare(b.name)).map((p) => [p.id, p.name]),
)
export const tabs = { missions: 'Missions', days: 'Days', cast: 'People', scenes: 'Dialogue', events: 'Callbacks' }
export const effects = {
  scene: 'Use a different scene',
  opening: 'Change the opening',
  question: 'Add a question',
  request: 'Change a job request',
}
export const vehicles = { truck: 'Pickup', helicopter: 'Helicopter' }
export const pad = (n: number) => String(n).padStart(2, '0')
export const dayIDs = (b: Story, job: string) =>
  b.days.flatMap((day, i) => (dayMissions(day).includes(job) ? [i + 1] : []))
export const sceneName = (s: Scene) => names[s.person] + ' · ' + s.title
export const route = (m: Mission) => [m.from, ...(m.sights ?? []), m.to].join(' → ')
export function signalList(book: Story) {
  const signals: Record<string, string> = {}
  function add(k: string, choices: Choice[]) {
    const scene = book.scenes[k]
    if (!scene) return
    for (const c of choices) {
      signals[k + '.' + c.id] = sceneName(scene) + ' / ' + c.prompt
      if (c.replies) add(k, c.replies)
    }
  }
  for (const [id, s] of Object.entries(book.scenes)) add(id, s.choices)
  for (const e of book.events) if (e.effect === 'question') add(e.scene, [e.question])
  return signals
}

export function condition(book: Story, { when }: StoryEvent, signals?: Record<string, string>) {
  const parts = []
  if (when.day) parts.push('Day ' + when.day)
  if (when.mission)
    parts.push(book.missions[when.mission]?.title + ' · ' + phaseLabels[when.phase ?? 'open'].toLowerCase())
  if (when.transport) parts.push('By ' + vehicles[when.transport].toLowerCase())
  if (when.whistle) parts.push('Lou answered a whistle')
  if (when.completed) parts.push('Finished “' + book.missions[when.completed]?.title + '”')
  if (when.heard) {
    const labels = signals ?? signalList(book)
    parts.push(
      'Pilot to ' +
        when.heard
          .map((k) => {
            const scene = book.scenes[k.split('.')[0]]
            return scene && labels[k]
              ? names[scene.person].split(' ')[0] + ' “' + labels[k].split(' / ').at(-1) + '”'
              : 'a missing question'
          })
          .join(' or '),
    )
  }
  return parts.join(' · ')
}

export type Entry = Selection & { title: string; sub: string; search: string }
export function library(book: Story): Record<Section, Entry[]> {
  const signals = signalList(book)
  const entry = (section: Section, id: string, title: string, sub: string, more: unknown): Entry => ({
    section,
    id,
    title,
    sub,
    search: [title, sub, id, JSON.stringify(more)].join(' ').toLowerCase(),
  })
  return {
    days: book.days.map((d, i) =>
      entry(
        'days',
        String(i + 1),
        d.title,
        d.jobs.length + ' booked · ' + (d.calls?.length ?? 0) + (d.calls?.length === 1 ? ' call' : ' calls'),
        [
          d.note,
          d.lives,
          ...dayMissions(d).map((k) => book.missions[k].title),
          ...dayMissions(d).map((k) => names[book.missions[k].client]),
        ],
      ),
    ),
    cast: Object.entries(names).map(([k, name]) =>
      entry('cast', k, name, profiles[k].job, [book.cast[k], profiles[k].home.name, profiles[k].work.name]),
    ),
    missions: [...new Set([...book.days.flatMap(dayMissions), ...Object.keys(book.missions)])].map((k) => {
      const m = book.missions[k]
      return entry('missions', k, m.title, names[m.client] + ' · ' + kinds[m.type], [
        m,
        ...(m.contacts?.map((c) => names[c.person]) ?? []),
      ])
    }),
    scenes: Object.entries(book.scenes).map(([k, s]) => entry('scenes', k, s.title, names[s.person], s)),
    events: book.events.map((e) =>
      entry('events', e.id, e.title, names[book.scenes[eventScene(book, e)]?.person] + ' · ' + effects[e.effect], [
        e,
        condition(book, e, signals),
      ]),
    ),
  }
}

export function unique(title: string, taken: string[]) {
  const base =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^[0-9-]+/, '')
      .slice(0, 48)
      .replace(/-+$/, '') || 'new'
  let id = base,
    i = 2
  while (taken.includes(id) || Object.hasOwn(Object.prototype, id)) id = base + '-' + i++
  return id
}
export function move<T>(list: T[], i: number, by: number) {
  if (i + by >= 0 && i + by < list.length) list.splice(i + by, 0, ...list.splice(i, 1))
}

// Keep day-based cues attached when the running order changes.
export function shiftDay(book: Story, index: number, by: number) {
  move(book.days, index, by)
  for (const { when } of book.events) {
    if (when.day === index + 1) when.day += by
    else if (when.day === index + by + 1) when.day -= by
  }
}

export function newChoice(): Choice {
  // Reusing the ID of a deleted reply can give an old save a new memory.
  return { id: 'reply-' + crypto.randomUUID().slice(0, 12), prompt: '', answer: '', recall: '' }
}

export function newScene(b: Story, person: string, title: string, opening = '') {
  const id = unique(title, Object.keys(b.scenes))
  b.scenes[id] = { person, title, opening, choices: [newChoice()] }
  return id
}

export function clients(m: Pick<Mission, 'type' | 'injury'>) {
  return Object.fromEntries(Object.entries(names).filter(([id]) => !treating(m, id)))
}

// Preserve the writing when the job changes. Only reset fields used by
// the previous physical operation. Invalid dependent callbacks are shown
// as draft issues so the writer can decide how to adapt their lines.
export function reconfigure(m: Mission, type: Mission['type']) {
  const wasPassenger = m.type === 'ride' || m.type === 'tour'
  m.type = type
  if (type !== 'freight') delete m.parcel
  if (type !== 'tour') delete m.sights
  if (!isRescue(type)) {
    delete m.clue
    delete m.injury
  }
  if (type === 'freight' || type === 'sling') {
    delete m.side
    delete m.plan
    delete m.arrival
  }
  if (type !== 'ride' && type !== 'tour') {
    delete m.waitingPose
    delete m.arrivalPose
  }
  if (type === 'freight') {
    m.parcel = 'relay'
    const [from, to] = consignments[m.parcel]
    Object.assign(m, { from, to })
  } else if (type === 'sling' || isRescue(type)) {
    Object.assign(m, fixedRoutes[type])
    if (isRescue(type)) Object.assign(m, { side: 1, plan: 'Waiting for help', arrival: 'Resting' })
  } else {
    if (!wasPassenger)
      Object.assign(m, { side: 1, plan: 'Looking out for the pilot', arrival: 'Checking the time' })
    if (type === 'tour') m.sights = ['Fire lookout', 'Dam works']
    else if (m.from === m.to) m.to = m.from === 'Riverside' ? 'Town green' : 'Riverside'
  }
}

export function assignClient(b: Story, id: string, client: string) {
  const job = b.missions[id]
  if (job.client === client) return
  // Keep the dialogue and its links. Make a copy only if the original
  // speaker still needs this scene elsewhere.
  for (const part of ['before', 'after'] as const) {
    const key = job[part]
    const shared =
      key === b.cast[job.client].scene ||
      !!personalScene(b, key) ||
      Object.values(b.missions).some((other) => other !== job && (other.before === key || other.after === key))
    if (shared) {
      const fresh = unique(key + '-' + client, Object.keys(b.scenes))
      b.scenes[fresh] = structuredClone(b.scenes[key])
      job[part] = fresh
    }
    b.scenes[job[part]].person = client
  }
  job.client = client
  job.contacts = job.contacts?.filter((c) => c.person !== client)
  delete job.clue
}

export function missionTemplate(
  b: Story,
  type: Mission['type'],
  client: string,
  title: string,
  parcel: NonNullable<Mission['parcel']>,
) {
  const id = unique(title, Object.keys(b.missions))
  // A new booking gets its own lines even when the same person already
  // has a similar job. A previous injury, search clue or promise belongs
  // to that story alone.
  const mission: Mission = {
    type,
    client,
    title,
    from: 'Riverside',
    to: 'Town green',
    request: '',
    before: '',
    after: '',
  }
  reconfigure(mission, type)
  if (type === 'ride' || type === 'tour') {
    Object.assign(mission, {
      side: 1,
      plan: 'Looking out for the pilot',
      arrival: 'Checking the time',
      waitingPose: 'watch',
      arrivalPose: 'read',
    })
    if (type === 'tour') mission.to = mission.from
  }
  if (type === 'freight') {
    const [from, to] = consignments[parcel]
    Object.assign(mission, { parcel, from, to })
  }
  if (type === 'medevac') mission.injury = { kind: 'arm', side: -1 }
  const rescue = isRescue(type)
  const guest = type === 'ride' || type === 'tour'
  const before = newScene(
    b,
    client,
    title + ' · Before',
    rescue ? 'I wasn’t sure you’d seen me.' : guest ? 'I thought I’d missed you.' : 'Glad you could fit me in.',
  )
  const after = newScene(
    b,
    client,
    title + ' · After',
    rescue ? 'I can hear my own teeth rattling.' : guest ? 'Thanks for the lift.' : 'That’s a weight off.',
  )
  b.scenes[before].choices = [
    rescue
      ? {
          id: 'local',
          prompt: 'Ready to get out of here?',
          answer: 'I was ready about an hour ago.',
          recall: 'Still ready.',
        }
      : guest
        ? {
            id: 'local',
            prompt: 'Got everything?',
            answer: 'Let me check all my pockets one more time.',
            recall: 'Yes. Same as last time.',
          }
        : {
            id: 'local',
            prompt: 'Anything I should know?',
            answer: 'If you see me looking at my watch, it’s a nervous habit.',
            recall: 'Still works. Just checking.',
          },
  ]
  b.scenes[after].choices = [
    rescue
      ? {
          id: 'first',
          prompt: 'Can I get you anything?',
          answer: 'A blanket. Maybe two.',
          recall: 'I’m starting to warm up.',
        }
      : {
          id: 'first',
          prompt: 'Anything else?',
          answer: 'That’s everything. I owe you one.',
          recall: 'I’ll see you around.',
        },
  ]
  Object.assign(mission, { before, after })
  b.missions[id] = mission
  return id
}

export const relatedEvents = (b: Story, job: string) => {
  const m = b.missions[job]
  return b.events.filter(
    (e) =>
      e.when.mission === job ||
      e.when.completed === job ||
      [m.before, m.after].includes(eventScene(b, e)) ||
      e.when.heard?.some((k) => [m.before, m.after].includes(k.split('.')[0])),
  )
}
export function scenesForJob(b: Story, job: string) {
  const m = b.missions[job]
  const cues = b.events.filter(
    (e): e is Extract<StoryEvent, { effect: 'scene' }> => e.when.mission === job && e.effect === 'scene',
  )
  const before = cues.filter((e) => e.when.phase === 'waiting' || e.when.phase === 'search')
  return [
    ...before.map((e) => e.scene),
    m.before,
    ...cues.filter((e) => !before.includes(e) && e.when.phase !== 'paid').map((e) => e.scene),
    m.after,
    ...cues.filter((e) => e.when.phase === 'paid').map((e) => e.scene),
  ]
}

export function scenesFor(book: Story, { section, id }: Selection): string[] {
  let ids: string[]
  switch (section) {
    case 'days':
      ids = [
        ...dayMissions(book.days[Number(id) - 1]).flatMap((k) => scenesForJob(book, k)),
        ...Object.values(book.days[Number(id) - 1].lives ?? {}).flatMap((plan) =>
          Object.values(plan).flatMap((part) => (part.scene ? [part.scene] : [])),
        ),
        ...book.events.filter((e) => e.when.day === Number(id)).map((e) => eventScene(book, e)),
      ]
      break
    case 'cast':
      ids = [book.cast[id].scene, ...Object.keys(book.scenes).filter((k) => book.scenes[k].person === id)]
      break
    case 'missions':
      ids = scenesForJob(book, id)
      break
    case 'scenes':
      ids = [id]
      break
    case 'events':
      ids = [eventScene(book, book.events.find((e) => e.id === id)!)]
      break
  }
  return [...new Set(ids)]
}

export function dayFor(book: Story, selection: Selection) {
  const { section, id } = selection
  if (section === 'days') return Number(id)
  if (section === 'missions') return dayIDs(book, id)[0]
  const event = section === 'events' ? book.events.find((e) => e.id === id) : undefined
  if (event?.when.day) return event.when.day
  if (event?.when.mission) return dayIDs(book, event.when.mission)[0]
  if (event?.effect === 'request') return dayIDs(book, event.target)[0]
  const key = event?.scene ?? id
  if (section === 'scenes' && personalScene(book, key)) return personalScene(book, key)!.day
  const job = Object.keys(book.missions).find((k) =>
    section === 'cast' ? book.missions[k].client === key : scenesForJob(book, k).includes(key),
  )
  return (job && dayIDs(book, job)[0]) || 1
}

export function personalScene(book: Story, key: string) {
  const who = book.scenes[key]?.person
  for (const [i, day] of book.days.entries()) {
    const plan = day.lives?.[who]
    if (!plan) continue
    for (const period of ['morning', 'afternoon', 'evening'] as const) {
      if (plan[period]?.scene === key) return { day: i + 1, period }
    }
  }
}
