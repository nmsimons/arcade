import { injuryLabel } from '../injury.ts'
import { directory } from '../residents.ts'
import { consignments, party, partyNames, type Mission, type RescueType, type collectionPoints, type handoffs } from './schema.ts'

// Collection hints and dispatch refer to the same piece of furniture.
export const pickupAt: Record<keyof typeof collectionPoints, string> = {
  Riverside: 'the bench inside Riverside Dispatch',
  'Freight depot': 'the crates inside the freight depot',
  'Town green': 'the counter inside Pike Hardware',
}
const leaveAt: Record<keyof typeof handoffs, string> = {
  'Dam works': 'on the porch at Blackwood Hydro',
  'South muster': 'at the front of the shearing shed at South muster',
  'Logging camp': 'beside the sink in the logging camp kitchen',
  'Box Canyon': 'at the foot of the south wall, 24 m south of the Box Canyon clearing',
  'Fire lookout': 'at the foot of the fire tower ladder',
  'Lake shore': 'outside the easternmost cottage on the north shore',
  'South cove': 'outside the log cabin southeast of the South cove clearing',
  'Spruce hollow': 'outside the orange tent west of the Spruce hollow clearing',
  'Fox ridge': 'by the trail sign east of the Fox ridge clearing',
}

// Dispatch can supply a complete brief from the route until the author writes one.
export function brief(m: Mission) {
  if (m.request?.trim()) return m.request
  if (m.type === 'freight') {
    const parcel = consignments[m.parcel!][2].toLowerCase()
    return (
      'Collect the ' +
      parcel +
      ' from ' +
      pickupAt[m.from as keyof typeof pickupAt] +
      '. Leave it ' +
      leaveAt[m.to as keyof typeof leaveAt] +
      '.'
    )
  }
  if (m.type === 'sling')
    return 'Hover over the generator at the mill, rappel down and attach the tether. Lower it into the circle at Logging camp.'
  const resident = (id: string) => directory.find((p) => p.id === id)?.name ?? id
  const name = partyNames(party(m).map(resident))
  const meet =
    'Meet ' + name + ' on the ' + (m.side === -1 ? 'west' : 'east') + ' side of the landing at ' + m.from + '.'
  if (m.type === 'ride') return meet + ' Take them to ' + m.to + '.'
  if (m.type === 'tour') {
    const stops = m.sights ?? []
    const sights = stops.length > 4 ? 'the ' + stops.length + ' sights in order' : stops.join(', then ')
    return (
      meet +
      ' Make a slow pass over ' +
      sights +
      '. ' +
      (m.from === m.to ? 'Return to ' : 'Finish at ') +
      m.to +
      '.'
    )
  }
  const search: Record<RescueType, string> = {
    medevac: meet,
    mine: 'Leave the chopper hovering over the chimney. Follow the water downhill to the old mine. Find ' + name + ' near the falls and bring them back to the chimney for a hoist.',
    sar: 'Search the ' + m.from + ' for ' + name + '. Look for an orange cross by day or sweep your searchlight for two flashes at night. Land nearby or use the hoist.',
    woods: 'Look for ' + name + ' in the forest northeast of Logging camp. Whistle and listen for two notes.',
    pier: 'Meet ' + name + ' on the fishing pier north of the tents at Canyon camp.',
    cliff:
      'Find ' + name + ' on the first ledge above the bridge. ' + (m.injury
        ? 'Hoist from the ledge or climb 12 m up the north face and rope down together.'
        : 'Climb 12 m up the north face and rig both lines.'),
    cove: 'Look for ' + name + ' by the cabin southeast of the landing at South cove.',
  }
  const handoff = m.injury
    ? 'Land at Riverside and take them across the lane to Sal in Treatment.'
    : 'Sal will meet you at the Riverside pad.'
  const clue = m.clue?.trim().replace(/[.!?]+$/, '')
  const injury = m.injury && injuryLabel(m.injury)
  const described = injury && clue && new RegExp('\\b' + injury.replace(' injury', '') + '\\b', 'i').test(clue)
  return [search[m.type], clue && clue + '.', injury && !described && injury + '.', handoff]
    .filter(Boolean)
    .join(' ')
}
