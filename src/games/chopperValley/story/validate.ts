import {
  canTravel,
  collectionPoints,
  consignments,
  dayMissions,
  fixedRoutes,
  handoffs,
  isRescue,
  kinds,
  meetsAtLanding,
  migrateStory,
  passenger,
  phases,
  periods,
  places,
  roles,
  treating,
  winds,
} from './schema.ts'
import type { Choice, Mission, Problem, Section, Story } from './schema.ts'
import { activities, drives, milestones, stations, type Activity } from './stations.ts'

const object = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v)
const key = (id: string) =>
  typeof id === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(id) && !Object.hasOwn(Object.prototype, id)
const text = (v: unknown, max: number) => typeof v === 'string' && !!v.trim() && v.length <= max
const has = (map: object, id: string) => key(id) && Object.hasOwn(map, id)
const conditionKeys = new Set(['day', 'mission', 'phase', 'completed', 'heard', 'transport', 'whistle'])

function dayConflict(jobs: Mission[]) {
  if (!jobs.length) return 'Schedule a mission before starting this day.'
  if (new Set(jobs.map((m) => m.client)).size < jobs.length)
    return 'One person cannot take two bookings on the same day.'
  if (jobs.filter((m) => m.type === 'freight').length > 1) return 'Only one parcel can be in the world at a time.'
  if (jobs.filter((m) => m.type === 'sling').length > 1) return 'There is only one generator at the mill.'
  const rescue = jobs.filter((m) => isRescue(m.type))
  if (rescue.length > 1) return 'The hospital can take one rescue at a time.'
  if (rescue.length && jobs.some((m) => passenger(m) && treating(rescue[0], m.client)))
    return 'The treatment team must be at the hospital for this rescue.'
  const spots = jobs.filter(meetsAtLanding).map((m) => m.from + m.side)
  if (new Set(spots).size < spots.length)
    return 'Two people are waiting in the same spot. Change the meeting side.'
}

function checkRoute(m: Mission) {
  if (!has(kinds, m.type)) return 'Choose a mission type.'
  if (!places.includes(m.from) || !places.includes(m.to)) return 'Choose two known stops.'
  if (m.type === 'freight') {
    if (!m.parcel || !has(consignments, m.parcel)) return 'Choose a parcel.'
    if (!Object.hasOwn(collectionPoints, m.from) || !Object.hasOwn(handoffs, m.to))
      return 'Choose a collection counter and a delivery site.'
  }
  if (m.type === 'sling' || isRescue(m.type)) {
    const route = fixedRoutes[m.type]
    if ((m.type !== 'medevac' && route.from !== m.from) || route.to !== m.to)
      return 'Keep the surveyed sites for this operation.'
    if (m.type === 'medevac' && m.from === route.to) return 'Choose a pickup away from the hospital.'
    if (treating(m, m.client)) return 'Choose someone outside the treatment team for this rescue.'
  }
  if (m.clue !== undefined && (!isRescue(m.type) || !text(m.clue, 44)))
    return 'Give the search a clue of up to 44 characters or leave it blank.'
  if (m.type === 'ride' && m.from === m.to) return 'Give this passenger a destination.'
  if (
    [m.waitingPose, m.arrivalPose].some(
      (p) => p !== undefined && (!passenger(m) || !['read', 'watch'].includes(p)),
    )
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
    (s.untilCall === undefined || typeof s.untilCall==='boolean') &&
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
    book.version !== 2 ||
    !Array.isArray(book.days) ||
    !book.days.length ||
    !Array.isArray(book.events) ||
    ![book.cast, book.missions, book.scenes].every(
      (o) => object(o) && Object.keys(o).length && Object.keys(o).every(key) && Object.values(o).every(object),
    ) ||
    !book.days.every(
      (d) =>
        object(d) &&
        Array.isArray(d.jobs) &&
        (d.calls === undefined || (Array.isArray(d.calls) && d.calls.every(object))),
    ) ||
    !book.events.every((e) => object(e) && key(e.id) && object(e.when))
  ) {
    fail('This is not a Blackwood story file.')
    return results
  }
  const { days, cast, missions, scenes, events } = book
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
      if (problem) issue(problem)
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
            else if (
              part.scene !== undefined &&
              (!has(scenes, part.scene) || scenes[part.scene].person !== person)
            )
              issue('The timeline conversation must belong to this person.')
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
    if (!has(scenes, p.scene) || scenes[p.scene].person !== id) issue('Choose this person’s everyday scene.')
  }
  for (const [id, m] of Object.entries(missions)) {
    const issue = report('missions', id)
    if (!text(m.title, 64)) issue('Give the mission a title of up to 64 characters.')
    if (typeof m.request !== 'string' || m.request.length > 360)
      issue('Use up to 360 characters or leave the request blank for dispatch.')
    if (!has(cast, m.client)) issue('Choose a member of the cast.')
    if (Object.hasOwn(m, 'fare')) issue('Remove the fixed fare. Dispatch calculates the price.')
    if (m.parcel !== undefined && m.type !== 'freight') issue('Only a delivery can include a parcel.')
    if (m.weather !== undefined && !has(winds, m.weather)) issue('Choose a weather forecast.')
    if (m.contacts !== undefined) {
      if (
        !Array.isArray(m.contacts) ||
        m.contacts.some((c) => !object(c) || !has(cast, c.person) || !has(roles, c.role))
      )
        issue('Choose a named person and their role.')
      else {
        if (new Set([m.client, ...m.contacts.map((c) => c.person)]).size !== m.contacts.length + 1)
          issue('Give each person one role in this job.')
        if (m.contacts.filter((c) => c.role === 'caller').length > 1) issue('Choose just one caller.')
      }
    }
    if ([m.before, m.after].some((k) => !has(scenes, k) || scenes[k].person !== m.client))
      issue('Both scenes must belong to the client.')
    const badRoute = checkRoute(m)
    if (badRoute) issue(badRoute)
  }
  const signals = new Set<string>()
  function checkChoices(id: string, list: Choice[], issue: (s: string) => void, depth = 0) {
    if (!Array.isArray(list) || !list.length || list.length > 3 || depth > 2)
      return issue('Allow one to three replies and at most three exchanges.')
    for (const option of list) {
      if (!object(option) || !key(option.id)) {
        issue('A reply needs a stable ID.')
        continue
      }
      const ref = id + '.' + option.id
      if (signals.has(ref)) issue('Two replies share the same memory.')
      signals.add(ref)
      if (!text(option.prompt, 60)) issue('Write a pilot reply of up to 60 characters.')
      if (!text(option.answer, 220) || !text(option.recall, 220))
        issue('Write both the answer and the return line, up to 220 characters each.')
      if (option.replies !== undefined) checkChoices(id, option.replies, issue, depth + 1)
    }
  }
  for (const [id, scene] of Object.entries(scenes)) {
    const issue = report('scenes', id)
    if (!has(cast, scene.person)) issue('Choose the speaker.')
    if (!text(scene.title, 80)) issue('Give this scene a title of up to 80 characters.')
    if (!text(scene.opening, 220)) issue('Write an opening line of up to 220 characters.')
    checkChoices(id, scene.choices, issue)
  }
  const ids = new Set<string>()
  for (const event of events) {
    const { id, when } = event
    const issue = report('events', id)
    if (ids.has(id)) issue('Two events share an ID.')
    ids.add(id)
    if (!text(event.title, 80)) issue('Give the event a title of up to 80 characters.')
    if (event.effect !== 'request' && !has(scenes, event.scene)) issue('Choose a scene.')
    if (event.effect === 'question') {
      if (scenes[event.scene]?.choices?.length >= 3)
        issue('Leave space for the extra question by giving the scene one or two choices.')
      checkChoices(event.scene, [event.question], issue)
    } else if (event.effect === 'opening') {
      if (!text(event.line, 220)) issue('Write an alternate opening of up to 220 characters.')
    } else if (event.effect === 'request') {
      if (!has(missions, event.target)) issue('Choose the request to change.')
      if (!text(event.line, 360)) issue('Write a request of up to 360 characters.')
      if (when.day && (!days[when.day - 1] || !dayMissions(days[when.day - 1]).includes(event.target)))
        issue('That request is not on the board that day.')
      if (
        when.mission &&
        when.mission !== event.target &&
        !days.some((d) => dayMissions(d).includes(event.target) && dayMissions(d).includes(when.mission!))
      )
        issue('The two jobs never appear on the same board.')
    } else if (event.effect !== 'scene') issue('Choose what happens.')
    if (!(when.day || when.mission || when.completed || when.heard)) issue('Set at least one condition.')
    for (const field of Object.keys(when))
      if (!conditionKeys.has(field)) issue('Unknown condition “' + field + '”.')
    if (when.day !== undefined && (!Number.isInteger(when.day) || when.day < 1 || when.day > days.length))
      issue('Choose an existing day.')
    if (when.mission !== undefined) {
      if (!has(missions, when.mission)) issue('Choose the active mission.')
      else if (!phases(missions[when.mission].type).includes(when.phase ?? 'open'))
        issue('Choose a stage of this mission.')
      else if (when.phase === 'sight' && missions[when.mission].sights?.length === 1)
        issue('Choose a tour with at least two sights for a halfway point.')
      else if (when.day && (!days[when.day - 1] || !dayMissions(days[when.day - 1]).includes(when.mission)))
        issue('That mission is not on the board that day.')
    } else if (when.phase !== undefined) issue('Select a mission for this stage.')
    const active = when.mission && missions[when.mission]
    if (
      when.transport !== undefined &&
      (!active || !canTravel(active.type, when.phase) || !['truck', 'helicopter'].includes(when.transport))
    )
      issue('Choose a vehicle and a mission stage after the journey has started.')
    if (when.whistle !== undefined && (when.whistle !== true || !active || active.type !== 'woods'))
      issue('Only the forest search has an answering whistle.')
    if (when.completed !== undefined && !has(missions, when.completed)) issue('Choose a completed mission.')
  }
  for (const event of events) {
    const { id, when } = event
    if (
      when.heard !== undefined &&
      (!Array.isArray(when.heard) || !when.heard.length || when.heard.some((k) => !signals.has(k)))
    )
      report('events', id)('The reply this event remembers is missing. Choose another one.')
    else if (
      event.effect === 'question' &&
      when.heard?.length &&
      when.heard.every((k) => k === event.scene + '.' + event.question?.id)
    )
      report('events', id)('A question cannot depend on its own answer.')
  }
  return results
}

export function checkedStory(value: unknown) {
  value = migrateStory(value)
  const problem = validateStory(value)[0]
  if (problem) throw Error('Blackwood ' + problem.section + '/' + problem.id + ' · ' + problem.message)
  return value as Story
}
