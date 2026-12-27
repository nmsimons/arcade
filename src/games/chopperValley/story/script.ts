import { manuscript, speaker, dayLabel } from '../../../../dev/chopper-valley/teleplay/manuscript.mjs'
import alternate from '../../../../dev/chopper-valley/teleplay/other-takes.fountain?raw'
import { problemWithLine, variableFor, type Lines } from '../../../../dev/chopper-valley/teleplay/gameLines.ts'
import type { Problem } from './schema.ts'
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
  ['1', 'jasonTruck boCar boTruck'],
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

export function dialogueLibrary(data: Lines): Entry[] {
  return script.map(s => {
    const sub = sceneDate(s) + ' · ' + s.lines.length + (s.lines.length === 1 ? ' line' : ' lines')
    const speech = s.lines.map(l => l.who + ' ' + data[l.group][l.key]).join(' ')
    const search = [s.title, sub, s.mission, speech].join(' ').toLowerCase()
    return { section: 'dialogue', id: s.id, title: s.title, sub, search }
  })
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
