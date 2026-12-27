import { searchArea } from '../backcountry.ts'
import { conversationIssues } from './conversations.ts'
import { presentOn, visitors } from '../visitors.ts'
import { seasonLength } from '../summerCalendar.ts'
import {
  collectionPoints,
  consignments,
  dayMissions,
  fixedRoutes,
  handoffs,
  isRescue,
  kinds,
  landings,
  meetsAtLanding,
  migrateStory,
  passenger,
  party,
  periods,
  places,
  roles,
  treating,
  winds,
} from './schema.ts'
import type { Mission, Problem, Section, Story } from './schema.ts'
import { activities, drives, milestones, stations, type Activity } from './stations.ts'

const object = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v)
const key = (id: string) =>
  typeof id === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(id) && !Object.hasOwn(Object.prototype, id)
const text = (v: unknown, max: number) => typeof v === 'string' && !!v.trim() && v.length <= max
const has = (map: object, id: string) => key(id) && Object.hasOwn(map, id)

function dayConflict(jobs: Mission[]) {
  if (!jobs.length) return 'Schedule a mission before starting this day.'
  const travellers = jobs.flatMap(party)
  if (new Set(travellers).size < travellers.length)
    return 'One person cannot take two bookings on the same day.'
  if (jobs.filter((m) => m.type === 'freight').length > 1) return 'Only one parcel can be in the world at a time.'
  if (jobs.filter((m) => m.type === 'sling').length > 1) return 'There is only one generator at the mill.'
  const rescue = jobs.filter((m) => isRescue(m.type))
  if (rescue.length > 1) return 'The hospital can take one rescue at a time.'
  if (rescue.length && jobs.some((m) => passenger(m) &&
      party(m).some(id => treating(rescue[0], id))))
    return 'The treatment team must be at the hospital for this rescue.'
  const spots = jobs.filter(meetsAtLanding).map((m) => m.from + m.side)
  if (new Set(spots).size < spots.length)
    return 'Two people are waiting in the same spot. Change the meeting side.'
}

function checkRoute(m: Mission, summer: boolean) {
  if (m.line && !(summer && ['patrol','marker','connection'].includes(m.line) && m.type === 'ride' &&
      m.helicopter && m.from === 'Dam works' && m.to === m.from && m.client === 'ken'))
    return 'Keep Ken’s helicopter circuit at Dam works.'
  if (m.stopover && !(summer && m.stopover === 'Lost Timber' && m.type === 'tour' &&
      m.client === 'vera' && m.sights?.length === 1 && m.sights[0] === 'Mill yard'))
    return 'Keep Vera’s Lost Timber stop and mill flyover.'
  if (m.pass && !(summer && m.type === 'tour' && ['birthday','ridge','channel','crossing','smoke'].includes(m.pass)))
    return 'Keep the special flyover on a sightseeing mission.'
  if (m.hitch && m.type !== 'ride') return 'A spare seat requires a passenger trip.'
  if (m.lift && !(summer && m.type === 'sling' && ['deck','return'].includes(m.lift)))
    return 'Choose the original sling load.'

  if (!has(kinds, m.type)) return 'Choose a mission type.'
  if (m.type === 'sar' && !searchArea(m.from)) return 'Choose a backcountry search area.'
  if ((m.type !== 'sar' && !landings.includes(m.from)) || !landings.includes(m.to)) return 'Choose two known stops.'
  if (m.type === 'freight') {
    if (!m.parcel || !has(consignments, m.parcel)) return 'Choose a parcel.'
    if (!Object.hasOwn(collectionPoints, m.from) || !Object.hasOwn(handoffs, m.to))
      return 'Choose a collection counter and a delivery site.'
  }
  if (m.type === 'sling' || isRescue(m.type)) {
    const route = m.lift === 'deck' ? { from: 'Mill yard', to: 'North bank' } :
      m.lift === 'return' ? { from: 'Logging camp', to: 'Mill yard' } : fixedRoutes[m.type]
    if ((m.type !== 'medevac' && m.type !== 'sar' && route.from !== m.from) || route.to !== m.to)
      return 'Keep the surveyed sites for this operation.'
    if (m.type === 'medevac' && m.from === route.to) return 'Choose a pickup away from the hospital.'
    if (m.type === 'sar' && !m.injury) return 'Give the patient an injury so the pilot can carry and hoist them.'
    if (m.type === 'mine' && !m.injury) return 'Give the mine patient an injury for the carry out.'
    if (treating(m, m.client)) return 'Choose someone outside the treatment team for this rescue.'
  }
  if (m.clue !== undefined && (!isRescue(m.type) || !text(m.clue, 44)))
    return 'Give the search a clue of up to 44 characters or leave it blank.'
  if (m.helicopter !== undefined && (m.type !== 'ride' || m.helicopter !== true))
    return 'Only a passenger can request a helicopter. Leave it unset for the usual service.'
  if (m.type === 'ride' && !m.line && m.from === m.to) return 'Give this passenger a destination.'
  if (
    (m.waitingPose !== undefined && (!passenger(m) || !['read', 'watch', 'pour'].includes(m.waitingPose))) ||
    (m.arrivalPose !== undefined && (!passenger(m) || !['read', 'watch'].includes(m.arrivalPose)))
  )
    return 'Choose a waiting and arrival pose for a passenger trip.'
  if (
    m.type === 'tour' &&
    (!Array.isArray(m.sights) ||
      !m.sights.length ||
      new Set(m.sights).size !== m.sights.length ||
      m.sights.some((s) => !places.includes(s)))
  )
    return 'Choose different sights on the chart.'
  if (m.type !== 'tour' && m.sights !== undefined) return 'Only a sightseeing trip can have stops en route.'
  if (m.type !== 'freight' && m.type !== 'sling') {
    if (![1, -1].includes(m.side ?? 0)) return 'Choose the passenger’s meeting side.'
    if (!text(m.plan, 100) || !text(m.arrival, 100)) return 'Describe what the passenger is doing at both ends.'
    if (meetsAtLanding(m) && m.from === 'North bank' && m.side === -1)
      return 'The west side of North bank is rock. Meet on the east side.'
  }
  if (
    m.injury !== undefined &&
    (!object(m.injury) ||
      !isRescue(m.type) ||
      (m.injury.kind !== 'head' && (!['leg', 'arm'].includes(m.injury.kind) || ![-1, 1].includes(m.injury.side))))
  )
    return 'Check the rescue injury.'
}

function validSteps(steps: Activity[],cast:Story['cast'],person:string,roster:string[]=[]) {
  return Array.isArray(steps) && steps.length > 0 && steps.every((s,i) =>
    object(s) && typeof s.at === 'string' && (s.at === 'here' || Object.hasOwn(stations, s.at)) && has(activities, s.motion) && text(s.action, 100) &&
    (s.motion!=='paw' || s.at==='stanley') &&
    (s.meet===undefined || s.meet!==person && has(cast,s.meet)) &&
    (s.after===undefined || !s.meet && object(s.after) && roster.includes(s.after.mission) && has(milestones,s.after.when)) &&
    (s.via===undefined || i>0 && has(drives,s.via) && drives[s.via].owner===person && drives[s.via].to===s.at) &&
    (s.seconds === undefined || (Number.isInteger(s.seconds) && s.seconds >= 1 && s.seconds <= 3600)))
}

// The editor, the dev server and the shipped book use the same checks.
// Keys are saved in the player's log. A renamed title must never retire a booking.
export function validateStory(input: unknown, previous?: Story): Problem[] {
  const results: Problem[] = []
  const report = (section: Section, id: string) => (message: string) => {
    results.push({ section, id, message })
  }
  const fail = report('days', '1')
  const book = input as Story
  if (
    !object(input) ||
    book.version !== 3 ||
    !Array.isArray(book.days) ||
    !book.days.length ||
    ![book.cast, book.missions].every(
      (o) => object(o) && Object.keys(o).length && Object.keys(o).every(key) && Object.values(o).every(object),
    ) ||
    !book.days.every(
      (d) =>
        object(d) &&
        Array.isArray(d.jobs) &&
        (d.calls === undefined || (Array.isArray(d.calls) && d.calls.every(object))),
    )
  ) {
    fail('This is not a Blackwood story file.')
    return results
  }
  const { days, cast, missions, edition } = book
  if (book.summer !== undefined) {
    if (!object(book.summer) || !book.summer.edition || book.summer.summer || edition)
      return [{ section: 'days', id: '1', message: 'Check the summer calendar.' }]
    const expected = { ...cast, eddie: { note: '' }, ...Object.fromEntries(Object.keys(visitors).map(k => [k, { note: '' }])) }
    results.push(...validateStory(book.summer, { ...book.summer, cast: expected, missions: previous?.summer?.missions ?? {} }))
  }
  if (edition && (!object(edition) || days.length !== seasonLength ||
      ![edition.titles, edition.notes, edition.schedules].every(list => Array.isArray(list) &&
        list.every(n => Number.isInteger(n) && n >= 1 && n <= seasonLength)) ||
      !object(edition.dates) || Object.entries(edition.dates).some(([id, date]) =>
        !has(missions,id) || !Number.isInteger(date) || !days[date-1]) ||
      !object(edition.nights) || !object(edition.alternatives) ||
      Object.entries(edition.alternatives).some(([id, option]) => !has(missions,id) || !object(option) ||
        !Number.isInteger(option.date) || !days[option.date-1] || option.replaces && !has(missions,option.replaces)) ||
      !object(edition.stops) || Object.values(edition.stops).some(row => !object(row) ||
        Object.entries(row).some(([id,parts]) => !has(cast,id) || !Array.isArray(parts) || parts.some(p => !has(periods,p)))) ||
      !object(edition.originals) || !object(edition.fields) || !object(edition.routines) ||
      Object.entries(edition.originals).some(([alias,id]) => !has(missions,alias) || !has(missions,id)) ||
      Object.entries(edition.fields).some(([id, fields]) => !has(missions,id) || !Array.isArray(fields) ||
        fields.some(field => typeof field !== 'string' || !/^[a-z][a-zA-Z]*$/.test(field) || Object.hasOwn(Object.prototype,field))) ||
      Object.entries(edition.routines).some(([id, parts]) => !has(cast,id) || !Array.isArray(parts) ||
        parts.some(part => !has(periods,part))))) {
    fail('Check the 60 summer dates and their changes.')
    return results
  }
  if (previous) {
    if (
      Object.keys(previous.cast).some((id) => !has(cast, id)) ||
      Object.keys(cast).some((id) => !has(previous.cast, id))
    )
      fail('The cast must match the residents in the valley.')
    for (const id of Object.keys(previous.missions))
      if (!has(missions, id))
        fail('Keep existing mission IDs for saved games. Remove the mission from the schedule instead.')
  }
  const note = (n: unknown) => typeof n === 'string' && n.length <= 1500
  days.forEach((d, i) => {
    const issue = report('days', String(i + 1))
    if (!text(d.title, 80) || !note(d.note))
      issue('Give the day a title and keep the notes under 1,500 characters.')
    const roster = dayMissions(d)
    if (roster.some((id) => !has(missions, id))) issue('One of the scheduled missions is missing.')
    else if (new Set(roster).size < roster.length) issue('Schedule this mission only once per day.')
    else {
      const problem = dayConflict(roster.map((id) => missions[id]))
      if (problem && (!edition || roster.length)) issue(problem)
      if (edition) {
        if (new Set(roster.map(id => edition.originals[id] ?? id)).size !== roster.length)
          issue('Use only one version of the same booking per day.')
        for (const key of roster) {
          const mission = missions[key]
          if (party(mission).includes('eddie')) issue('Eddie is on the ground crew. Choose another passenger.')
          if (mission.hitch && !d.calls?.some(c => c.id === key && c.when === 'completed'))
            issue('A spare seat must follow a completed mission.')
          for (const person of party(mission)) if (typeof person === 'string' && !presentOn(person,i+1))
            issue(person.charAt(0).toUpperCase()+person.slice(1)+' is away on day '+(i+1)+'. Choose someone in the valley.')
        }
      }
    }
    const pending = new Map(d.calls?.map((c) => [c.id, c]))
    for (const call of d.calls ?? []) {
      const when = call.when
      if (!['check-in', 'delay', 'accepted', 'completed', 'either'].includes(when))
        issue('Choose when the call comes in.')
      const keys = ['id', 'when']
      if (when === 'delay' || when === 'either') keys.push('seconds')
      if (when === 'accepted' || when === 'completed' || when === 'either') keys.push('after')
      if (Object.keys(call).some((k) => !keys.includes(k)))
        issue('Remove fields that do not belong to this call trigger.')
      if (
        (call.when === 'delay' || call.when === 'either') &&
        (!Number.isInteger(call.seconds) || call.seconds < 1 || call.seconds > 3600)
      )
        issue('Set the call delay to 1–3,600 seconds after check-in.')
      if (call.when === 'accepted' || call.when === 'completed' || call.when === 'either') {
        if (edition?.nights[i + 1] === call.after && d.jobs.includes(call.after) && missions[call.after] && isRescue(missions[call.after].type))
          issue('A daytime call cannot wait for an overnight rescue.')
        if (call.after === call.id || !roster.includes(call.after))
          issue('A call needs another mission on this day.')
      }
      // Follow only hard dependencies. A timer can break the chain.
      const seen = new Set<string>()
      let link: typeof call | undefined = call
      while (link?.when === 'accepted' || link?.when === 'completed') {
        if (seen.has(link.id)) {
          issue('These calls wait for each other. Schedule one or give it a timer.')
          break
        }
        seen.add(link.id)
        link = pending.get(link.after)
      }
    }
    if (d.lives !== undefined) {
      if (!object(d.lives)) issue('Check the personal timelines.')
      else
        for (const [person, plan] of Object.entries(d.lives)) {
          if (!has(cast, person) || !object(plan)) {
            issue('Choose a resident for this timeline.')
            continue
          }
          for (const [time, part] of Object.entries(plan)) {
            if (!has(periods, time) || !object(part) || !note(part.note))
              issue('Check the time and note for this person.')
            else if (part.steps !== undefined && !validSteps(part.steps,cast,person,roster))
              results.push({section:'days',id:String(i+1),timeline:person,period:time as keyof typeof periods,
                message:'Check '+person+'’s '+time+' stops. Choose a place, activity, short action and 1–3,600 seconds. Only wait for people or missions on this day.'})
          }
        }
    }
  })
  for (const [id, p] of Object.entries(cast)) {
    const issue = report('cast', id)
    if (p.routine !== undefined && (!object(p.routine) ||
      Object.entries(p.routine).some(([time,steps])=>!has(periods,time) || !validSteps(steps,cast,id))))
      issue('Check the usual routine for this person.')
    if (!note(p.note)) issue('Keep the character notes under 1,500 characters.')
  }
  for (const [id, m] of Object.entries(missions)) {
    const issue = report('missions', id)
    if (!text(m.title, 64)) issue('Give the mission a title of up to 64 characters.')
    if (typeof m.request !== 'string' || m.request.length > 360)
      issue('Use up to 360 characters or leave the mission brief blank for dispatch.')
    if (m.completion !== undefined && (!text(m.completion,160) || /[\r\n]/.test(m.completion)))
      issue('Keep the completion dialogue to one line of up to 160 characters.')
    if (!has(cast, m.client)) issue('Choose a member of the cast.')
    if (m.companions !== undefined) {
      if (!passenger(m)) issue('Only a passenger trip or tour can have companions.')
      if (!Array.isArray(m.companions) || m.companions.length > 2)
        issue('Choose up to two companions. There are three passenger seats.')
      else if (m.companions.some(id => !has(cast, id)) || new Set(party(m)).size !== m.companions.length + 1)
        issue('Choose a different cast member for each seat.')
    }
    if (Object.hasOwn(m, 'fare')) issue('Remove the fixed fare. Dispatch calculates the price.')
    if (['mood', 'sentiment', 'before', 'after'].some(field => Object.hasOwn(m, field)))
      issue('Keep the story in the brief. Each person reacts to their own experience.')
    if (m.parcel !== undefined && m.type !== 'freight') issue('Only a delivery can include a parcel.')
    if (m.weather !== undefined && !has(winds, m.weather)) issue('Choose a weather forecast.')
    if (m.contacts !== undefined) {
      if (
        !Array.isArray(m.contacts) ||
        m.contacts.some((c) => !object(c) || !has(cast, c.person) || !has(roles, c.role))
      )
        issue('Choose a named person and their role.')
      else {
        if (m.contacts.some(c => party(m).includes(c.person)) ||
            new Set(m.contacts.map((c) => c.person)).size !== m.contacts.length)
          issue('Give each person one role in this job.')
        if (m.contacts.filter((c) => c.role === 'caller').length > 1) issue('Choose just one caller.')
      }
    }
    if (m.briefs !== undefined) {
      if (!Array.isArray(m.briefs)) issue('Check the alternate briefs.')
      else {
        const seen = new Set<string>()
        for (const b of m.briefs) {
          if (!object(b) || !has(missions, b.after) || b.after === id) {
            issue('Choose a different earlier mission for the alternate brief.')
            continue
          }
          if (b.visit !== undefined && typeof b.visit !== 'boolean') issue('Check the visit after the job.')
          if (!text(b.request, 360)) issue('Write an alternate brief of up to 360 characters.')
          const condition = b.after + (b.visit ? '.visit' : '')
          if (seen.has(condition)) issue('Two briefs have the same conditions.')
          seen.add(condition)
        }
      }
    }
    const badRoute = checkRoute(m, !!book.edition)
    if (badRoute) issue(badRoute)
  }
  results.push(...conversationIssues(book))
  return results
}

export function checkedStory(value: unknown) {
  value = migrateStory(value)
  const problem = validateStory(value)[0]
  if (problem) throw Error('Blackwood ' + problem.section + '/' + problem.id + ' · ' + problem.message)
  return value as Story
}
