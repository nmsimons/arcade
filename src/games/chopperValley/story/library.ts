import { presentOn } from '../visitors.ts'
import { directory, people } from '../residents.ts'
import {
  consignments,
  dayMissions,
  fixedRoutes,
  isRescue,
  kinds,
  treating,
} from './schema.ts'
import type { Mission, Section, Selection, Story } from './schema.ts'

export const profiles = Object.fromEntries(directory.map((p) => [p.id, p]))
export const names = Object.fromEntries(
  [...directory].sort((a, b) => a.name.localeCompare(b.name)).map((p) => [p.id, p.name]),
)
export const tabs = { missions: 'Missions', days: 'Days', cast: 'People', dialogue: 'Dialogue' }
export const vehicles = { truck: 'SUV', helicopter: 'Helicopter' }
export const pad = (n: number) => String(n).padStart(2, '0')
export const dayIDs = (b: Story, job: string) =>
  b.days.flatMap((day, i) => (dayMissions(day).includes(job) ? [i + 1] : []))
export const route = (m: Mission) => [m.from, ...(m.stopover ? [m.stopover] : []), ...(m.sights ?? []), m.to].join(' → ')
export type Entry = Selection & { title: string; sub: string; search: string }
export function library(book: Story) {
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
        !dayMissions(d).length ? 'Day off' : d.jobs.length + ' booked · ' + (d.calls?.length ?? 0) + (d.calls?.length === 1 ? ' call' : ' calls'),
        [
          d.note,
          d.lives,
          ...dayMissions(d).map((k) => book.missions[k].title),
          ...dayMissions(d).map((k) => names[book.missions[k].client]),
        ],
      ),
    ),
    cast: Object.entries(names).filter(([id]) => book.cast[id]).map(([k, name]) =>
      entry('cast', k, name, profiles[k].job, [book.cast[k], profiles[k].home.name, profiles[k].work.name]),
    ),
    missions: [...new Set([...book.days.flatMap(dayMissions), ...Object.keys(book.missions)])].map((k) => {
      const m = book.missions[k]
      return entry('missions', k, m.title, names[m.client] + ' · ' + kinds[m.type] + (book.edition && dayIDs(book,k).length ? ' · Day ' + dayIDs(book,k).join(', ') : ''), [
        m,
        ...(m.companions?.map(id => names[id]) ?? []),
        ...(m.contacts?.map((c) => names[c.person]) ?? []),
      ])
    }),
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

export function shiftDay(book: Story, index: number, by: number) {
  move(book.days, index, by)
}

export function clients(m: Pick<Mission, 'type' | 'injury'>, book?: Story) {
  return Object.fromEntries(Object.entries(names).filter(([id]) => id !== 'eddie' && (book ? book.cast[id] : people.some(p => p.id === id)) && !treating(m, id)))
}

// Preserve the brief and reset only the fields specific to the previous job.
export function reconfigure(m: Mission, type: Mission['type']) {
  const wasPassenger = m.type === 'ride' || m.type === 'tour'
  if (m.type === 'sar' && (type === 'ride' || type === 'tour')) m.from = 'Town green'
  m.type = type
  delete m.line
  delete m.lift
  delete m.stopover
  delete m.pass
  delete m.hitch
  delete m.eitherBank
  if (type !== 'freight') delete m.parcel
  if (type !== 'tour') delete m.sights
  if (type !== 'ride') delete m.helicopter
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
    delete m.companions
    delete m.waitingPose
    delete m.arrivalPose
  }
  if (type === 'freight') {
    m.parcel = 'relay'
    const [from, to] = consignments[m.parcel]
    Object.assign(m, { from, to })
  } else if (type === 'sling' || isRescue(type)) {
    Object.assign(m, fixedRoutes[type])
    if (type === 'mine' || type === 'sar') m.injury ??= { kind: 'leg', side: 1 }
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
  if (job.companions?.includes(client)) {
    job.companions = job.companions.filter(id => id !== client)
    if (!job.companions.length) delete job.companions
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
  const mission: Mission = {
    type,
    client,
    title,
    from: 'Riverside',
    to: 'Town green',
    request: '',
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
  b.missions[id] = mission
  return id
}

export function dayFor(book: Story, selection: Selection) {
  const { section, id } = selection
  if (section === 'days') return Number(id)
  if (section === 'missions') return dayIDs(book, id)[0]
  const day = book.days.findIndex(d => dayMissions(d).some(key => {
    const m = book.missions[key]
    return m.client === id || m.companions?.includes(id) || m.contacts?.some(c => c.person === id)
  }))
  if (day >= 0) return day + 1
  return book.edition ? book.days.findIndex((_, i) => presentOn(id, i + 1)) + 1 : 1
}
