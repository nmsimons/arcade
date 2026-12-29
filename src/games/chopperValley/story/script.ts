import { manuscript, speaker, dayLabel } from '../../../../dev/chopper-valley/teleplay/manuscript.mjs'
import alternate from '../../../../dev/chopper-valley/teleplay/other-takes.fountain?raw'
import { problemWithLine, variableFor, type Lines } from '../../../../dev/chopper-valley/teleplay/gameLines.ts'
import { cues, isOriginal } from './cues.ts'
import { defaults, sources, starts, wording } from './conversations.ts'
import type { Problem, Story } from './schema.ts'
import type { Entry } from './library.ts'

const scripts = import.meta.glob<string>('../../../../dev/chopper-valley/teleplay/episodes/*.fountain', {
  eager: true, query: '?raw', import: 'default',
})
const { scenes } = manuscript(Object.keys(scripts).sort().map(path => scripts[path]), alternate)
type Speech = { group: string; key: string; who: string }
type Dialogue = { id: string; title: string; day: string; mission: string; lines: Speech[] }

// Fountain supplies the speaker, scene and date. Always read the words
// from the actual game, even for a line shared by two different endings.
export const script: Dialogue[] = []
for (const { id, title, mission, day, beats } of scenes.values()) {
  const lines = beats.flatMap(beat => {
    if (!beat.source || !beat.original) return []
    const [group, key] = beat.source.split('.')
    const who = speaker(beat.original.cue).toLowerCase().replace(/\b\w/g, c => c.toUpperCase())
    return [{ group, key, who }]
  })
  if (lines.length) script.push({ id, title, mission, day, lines })
}

// Optional exchanges, radio directions and letters outside the teleplay.
const extra = [
  ['0', 'jasonBag kitFour kitDays kitPark kitWalk kitFly kitSleep kitLanding kitSeat'],
  ['1', 'kenRelay kitHydroRide jasonTruck boCar boTruck'],
  ['2', 'dougPartner luciaSign'],
  ['5', 'louBranch louHearThat rayWaitingRoom'],
  ['7', 'natePlume'],
  ['8', 'ruthDirections ruthRoof'],
  ['21', 'minaPepper minaBreakfast'],
  ['27', 'minaPicnic'],
  ['29', 'eddieOffer eddieBack eddieClear eddieSteady abeEngine'],
  ['33', 'kenPickup kenRetry'],
  ['37', 'melLunch franInvitation'],
  ['42', 'valPicture valPrint'],
  ['43', 'juneOven'],
  ['46', 'tomDoor tomBridge'],
  ['47', 'inesSteam'],
  ['49', 'owenPier owenOther owenStone'],
  ['51', 'ruthCoffee'],
  ['54', 'franPlume'],
  ['57', 'veraDate'],
  ['59', 'juneButter'],
  ['60', 'jasonJune jasonWinter sylvieLetter minaLetter inesLetter juneLetter juneLetterRolls owenLetter kenLetter rayLetter lenaLetter franLetter'],
  ['63', 'franSeat franPhoto franBowls franSpot jasonPhoto jasonSeat franDinner'],
  ['*', 'eddieSheets eddieBoards eddiePorch eddieDispatch jasonCards evieSprings juneBank kitStandby boSpace boSUV boPad ruthKey'],
]
for (const [day, keys] of extra) {
  const lines = keys.split(' ').map(key => ({
    group: 'incidental', key, who: key.charAt(0).toUpperCase() + key.match(/^[a-z]+/)![0].slice(1),
  }))
  script.push({ id: 'extra-' + (day === '*' ? 'any' : day), day, lines,
    title: day === '60' ? 'Letters and goodbyes' : day === '*' ? 'Around the valley' :
      [...new Set(lines.map(l => l.who))].join(' & '),
    mission: 'Additional conversation' })
}
function radioScene(id: string, title: string, mission: string, labels: Record<string, string>) {
  script.push({ id, title, day: '*', mission,
    lines: Object.entries(labels).map(([key, who]) => ({ group: 'incidental', key, who })) })
}
radioScene('directions', 'Flying by landmarks', 'Kit or the passenger gives directions on approach', {
  kitRiverside: 'Kit · Riverside',
  kitMillYard: 'Kit · Mill yard',
  kitEastField: 'Kit · East field',
  kitFireLookout: 'Kit · Fire lookout',
  kitStockyard: 'Kit · Stockyard',
  kitDamWorks: 'Kit · Dam works',
  kitLoggingCamp: 'Kit · Logging camp',
  kitSouthMuster: 'Kit · South muster',
  kitCanyonCamp: 'Kit · Canyon camp',
  kitLakeShore: 'Kit · Lake shore',
  kitFreightDepot: 'Kit · Freight depot',
  kitBoxCanyon: 'Kit · Box Canyon',
  kitSouthCove: 'Kit · South cove',
  kitSpruceHollow: 'Kit · Spruce hollow',
  kitFoxRidge: 'Kit · Fox ridge',
  kitGraniteCrown: 'Kit · Granite crown',
  kitLostTimber: 'Kit · Lost Timber',
  kitMailTrain: 'Kit · Mail train',
  kitTrestle: 'Kit · Trestle',
  kitHotSprings: 'Kit · Hot springs',
  kitSteamingPools: 'Kit · Steaming pools',
  kitNorthBank: 'Kit · North bank',
  kitNearby: 'Kit · On approach',
})
radioScene('rescue-radio', 'Search and rescue', 'Searchlight calls and help in the mine', {
  patientPier: 'Patient · Pier', kitPier: 'Kit · Pier', patientCove: 'Patient · Cove', kitCove: 'Kit · Cove',
  patientRide: 'Patient · Hoist ready', patientChimney: 'Patient · Hoist needed',
})
radioScene('dispatch-radio', 'Extra bookings', 'Charters, power lines and a lift home', {
  kitCharterMail: 'Kit · Mail', kitHydro: 'Kit · Hydro', kitSling: 'Kit · Sling load',
  kenSpan: 'Ken · Marker', passengerHitch: 'Passenger · Spare seat',
})
script.sort((a,b) => (parseInt(a.day) || 0) - (parseInt(b.day) || 0))

export const sceneDate = (d: Dialogue) => d.day === '*' ? 'Various days' : dayLabel(d.day)
export const scenesOn = (date: number) => script.filter(s => {
  const [start, end = start] = s.day.split('–').map(Number)
  return date >= start && date <= end
})

// A screenplay scene may contain several independent game cues. Attach
// each exchange once, where the largest part of its script is shown.
export const owners = new Map<string, string>()
export const pages = new Map<string, string[]>()
export const relatedCue = new Map<string, string>()
for (const [id, turns] of Object.entries(cues)) {
  const keys = new Set<string>(turns.flatMap(t => t.keys))
  const score = (s: Dialogue) => s.lines.filter(l => keys.has(l.group + '.' + l.key)).length
  const best = script.reduce((a, b) => score(a) >= score(b) ? a : b)
  owners.set(id, best.id)
  pages.set(best.id, [...pages.get(best.id) ?? [], id])
  for (const key of keys) relatedCue.set(key, best.id)
}

export function conversationsOn(book: Story, page: string) {
  return (book.conversations?.[page]?.start ? [page] : pages.get(page) ?? []).map(id => ({
    id, talk: book.conversations?.[id] ?? defaults[id],
  }))
}

export function newTalks(book: Story) {
  return Object.entries(book.conversations ?? {}).flatMap(([id, talk]) =>
    !isOriginal(id) && talk.start ? [{ id, title: talk.title || 'Untitled conversation', start: talk.start, lines: talk.lines }] : [])
}

export function dialogueLibrary(book: Story): Entry[] {
  const data = book.dialogue!
  const custom: Entry[] = newTalks(book).map(({id, title, start}) => ({
    section: 'dialogue', id, title, sub: 'Day ' + start.day + ' · ' + starts[start.when], search: '',
  }))
  const entries: Entry[] = script.map(s => {
    const talks = conversationsOn(book, s.id)
    const linked = new Set(talks.flatMap(({id,talk}) => talk.lines.flatMap(l => sources(id,l))))
    const other = s.lines.filter(l => !linked.has(l.group + '.' + l.key))
    const count = other.length + talks.reduce((n,t) => n + t.talk.lines.length, 0)
    const sub = sceneDate(s) + ' · ' + count + (count === 1 ? ' line' : ' lines')
    const speech = other.map(l => l.who + ' ' + data[l.group][l.key]).join(' ')
    return { section: 'dialogue', id: s.id, title: s.title, sub, search: s.mission + ' ' + speech }
  })
  for (const e of [...custom, ...entries]) {
    const speech = conversationsOn(book, e.id).flatMap(({id, talk}) =>
      talk.lines.map(l => l.speaker + ' ' + wording(id, l, data)))
    e.search = [e.title, e.sub, e.search, ...speech].join(' ').toLowerCase()
  }
  return [...custom, ...entries]
}

export function dialogueIssues(data: Lines): Problem[] {
  const problems: Problem[] = []
  for (const scene of script) for (const { group, key, who } of scene.lines) {
    const reason = problemWithLine(group + '.' + key, data[group][key])
    if (reason) problems.push({ section: 'dialogue', id: scene.id, message: who + ' · ' + reason })
  }
  return problems
}
export { variableFor }
