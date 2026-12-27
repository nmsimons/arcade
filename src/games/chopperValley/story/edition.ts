import { presentOn } from '../visitors.ts'
import { beforeHandOff, defaultActivities } from '../summerLife.ts'
import { firstMorning } from '../workingDay.ts'
import { openDay } from '../daybook.ts'
import { orderBook } from '../extraWork.ts'
import { directory } from '../residents.ts'
import { newSummer, seasonLength } from '../season.ts'
import { defaultPlan } from '../summerSchedule.ts'
import { periods, party, passenger, isRescue, type Call, type Edition, type Mission, type Period, type Story } from './schema.ts'

export const rehearsalSeed = 7
const differs = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b)

// Project the same calendar dispatch uses into the editor. Repeated IDs
// (e.g. a different patient at the pier) need independent editable terms.
export function seasonBook(base: Story): Story {
  const edition: Edition = { originals: {}, dates: {}, alternatives: {}, nights: {}, titles: [], notes: [], schedules: [], fields: {}, routines: {}, stops: {} }
  const cast: Story['cast'] = Object.fromEntries(directory
    .map(p => [p.id, base.cast[p.id] ?? { note: '' }]))
  const missions: Story['missions'] = {}
  const season = newSummer(rehearsalSeed)
  const days = Array.from({ length: seasonLength }, (_, i) => {
    const n = i + 1
    const plan = defaultPlan(season, n)
    const { title, note, jobs, page } = plan
    const ids = new Map<string, string>()
    for (const job of jobs) {
      if (typeof job === 'string' || !job.terms) throw Error('Missing summer booking')
      const key = missions[job.id] ? job.id + '-day-' + n : job.id
      ids.set(job.id, key)
      edition.dates[key] = n
      if (key !== job.id) edition.originals[key] = job.id
      missions[key] = job.terms
    }
    const board: string[] = [], calls: Call[] = []
    for (const job of jobs) {
      if (typeof job === 'string') continue
      const id = ids.get(job.id)!
      if (job.overnight) edition.nights[n] = id
      if (!job.call) board.push(id)
      else calls.push({ ...job.call, id, ...('after' in job.call && { after: ids.get(job.call.after)! }) })
    }
    // Project the same guest rooms, post-flight visits and lookout shifts
    // as a morning with no prior decisions and a completed afternoon.
    const lives = structuredClone(base.days[page - 1]?.lives ?? {})
    if (n === 29 || n === 30) lives.eddie = { morning: {
      note: n === 29 ? 'On the rigging crew at Logging camp.' : 'Coffee at Dispatch or Turnoff Cabin.',
    } }
    const day = openDay({ ...firstMorning(), number: n, season }, jobs)
    day.shift = { page, title, note, off: plan.off, orders: orderBook(season.seed, n),
      ...(n === 42 && { ceremony: { line: 0 } }) }
    for (const part of Object.keys(periods) as Period[]) {
      for (const job of day.jobs) job.paid = part !== 'morning'
      for (const who of Object.keys(cast)) {
        if (!presentOn(who, n)) continue
        const ride = part === 'morning' && day.jobs.some(j => j.terms && party(j.terms).includes(who) &&
          (passenger(j.terms) || isRescue(j.terms.type)))
        const stops = ride ? beforeHandOff(day, who) : defaultActivities(day, who, part)
        if (!stops || !differs(stops, cast[who].routine?.[part])) continue
        const personal = (lives[who] ??= {})
        personal[part] = { note: personal[part]?.note ?? '', steps: structuredClone(stops) }
      }
    }
    for (const [who, plan] of Object.entries(lives)) {
      if (!presentOn(who, n) || page === 7 && ['sal','joy','art','anita'].includes(who)) delete lives[who]
      for (const beat of Object.values(plan)) for (const step of beat.steps ?? []) {
        if (step.after) step.after.mission = ids.get(step.after.mission) ?? step.after.mission
      }
    }
    return { title, note, jobs: board, ...(calls.length && { calls }), ...(Object.keys(lives).length && { lives }) }
  })
  // The same room can have two possible outings. Keep the other drawing
  // available to the writer without scheduling both on the same morning.
  for (const date of [15, 22, 31, 36, 49]) {
    const main = new Map(days[date - 1].jobs.map(id => [edition.originals[id] ?? id, id]))
    for (const seed of [0, 1]) {
      const other = defaultPlan({ ...newSummer(seed), keepsakes: { shears: true } }, date)
      for (const job of other.jobs) {
        if (typeof job === 'string' || !job.terms || main.has(job.id) || job.call && !job.terms.hitch) continue
        const key = job.terms.hitch ? 'ride-home-day-31' : job.id
        if (key !== job.id) edition.originals[key] = job.id
        edition.dates[key] = date
        missions[key] = job.terms
        const missing = [...main.keys()].find(id => !other.jobs.some(j => typeof j !== 'string' && j.id === id))
        edition.alternatives[key] = { date, ...(missing && { replaces: main.get(missing) }) }
      }
    }
  }
  for (const [key, mission] of Object.entries(base.missions)) missions[key] ??= mission
  return structuredClone({ version: 3, days, missions, cast, edition })
}

// On reopening, pick up changes in the underlying game (including spoken
// lines reused on the dispatch board). Retain the writer’s explicit choices.
export function reopenSeason(saved: Story | undefined, reference: Story): Story {
  if (!saved?.edition) return reference
  const changes = saved.edition
  const book = structuredClone(reference)
  if (saved.conversations) book.conversations = structuredClone(saved.conversations)
  for (const [id, mission] of Object.entries(saved.missions)) {
    const current = book.missions[id]
    if (!current) book.missions[id] = mission
    else for (const field of changes.fields[id] ?? []) {
      if (mission[field] === undefined) delete current[field]
      else Object.assign(current, { [field]: mission[field] })
    }
  }
  for (const [id, person] of Object.entries(saved.cast)) {
    const current = book.cast[id]
    current.note = person.note
    for (const part of changes.routines[id] ?? []) {
      const steps = person.routine?.[part]
      if (steps) (current.routine ??= {})[part] = steps
      else if (current.routine) delete current.routine[part]
    }
  }
  book.days.forEach((day, i) => {
    const n = i + 1
    const prior = saved.days[i]
    if (changes.titles.includes(n)) day.title = prior.title
    if (changes.notes.includes(n)) day.note = prior.note
    if (changes.schedules.includes(n)) {
      day.jobs = prior.jobs
      if (changes.nights[n]) book.edition!.nights[n] = changes.nights[n]
      else delete book.edition!.nights[n]
      if (prior.calls) day.calls = prior.calls
      else delete day.calls
    }
    for (const who of new Set([...Object.keys(prior.lives ?? {}), ...Object.keys(changes.stops[n] ?? {})])) {
      for (const part of Object.keys(periods) as Period[]) {
        const beat = prior.lives?.[who]?.[part]
        const edited = changes.stops[n]?.[who]?.includes(part)
        if (!beat && !edited) continue
        const steps = (edited ? beat : day.lives?.[who]?.[part])?.steps
        const life = ((day.lives ??= {})[who] ??= {})
        if (!beat && !steps) delete life[part]
        else life[part] = { note: beat?.note ?? '', ...(steps && { steps }) }
      }
    }
  })
  return book
}

// Keep enough information for shared validation and for the simulation
// to distinguish fixed editorial choices from generated defaults.
export function markEdits(book: Story, reference: Story): Story {
  const edition = structuredClone(reference.edition!)
  book.days.forEach((d, i) => {
    const old = reference.days[i]
    for (const who of new Set([...Object.keys(old.lives ?? {}), ...Object.keys(d.lives ?? {})])) {
      const parts = (Object.keys(periods) as Period[]).filter(part =>
        differs(old.lives?.[who]?.[part]?.steps, d.lives?.[who]?.[part]?.steps))
      if (parts.length) (edition.stops[i+1] ??= {})[who] = parts
    }
    if (d.title !== old.title) edition.titles.push(i + 1)
    if (d.note !== old.note) edition.notes.push(i + 1)
    const night = book.edition!.nights[i + 1]
    if (night !== edition.nights[i + 1] || differs(d.jobs, old.jobs) || differs(d.calls ?? [], old.calls ?? [])) {
      edition.schedules.push(i + 1)
      if (night) edition.nights[i + 1] = night
      else delete edition.nights[i + 1]
    }
  })
  for (const [id, m] of Object.entries(book.missions)) {
    const old = reference.missions[id]
    const fields = (Object.keys({ ...old, ...m }) as (keyof Mission)[]).filter(k => differs(m[k], old?.[k]))
    if (fields.length) edition.fields[id] = fields
  }
  for (const [id, person] of Object.entries(book.cast)) {
    const parts = (Object.keys(periods) as Period[]).filter(p => differs(person.routine?.[p], reference.cast[id]?.routine?.[p]))
    if (parts.length) edition.routines[id] = parts
  }
  return { ...book, edition, dialogue: undefined }
}


// Rehearse unscheduled work when the whole party is present. Replace only
// this copy of the morning, never a day in the writer’s draft.
export function tryBooking(book: Story, id: string) {
  const mission = book.missions[id]
  const option = book.edition?.alternatives[id]
  const date = option?.date ?? book.days.findIndex((_, i) =>
    party(mission).every(person => presentOn(person, i + 1))) + 1
  if (!date) throw Error('Choose passengers who are in the valley on the same day.')
  const copy = structuredClone(book)
  const day = copy.days[date - 1]
  if (option?.replaces && day.jobs.includes(option.replaces))
    day.jobs[day.jobs.indexOf(option.replaces)] = id
  else if (mission.hitch) {
    const after = day.jobs.find(k => (copy.edition?.originals[k] ?? k) === 'shears')
    if (!after) throw Error('This extra seat needs the shears delivery.')
    ;(day.calls ??= []).push({ id, when: 'completed', after })
  } else {
    copy.days[date - 1] = { title: mission.title, note: '', jobs: [id] }
  }
  return { book: copy, date }
}
