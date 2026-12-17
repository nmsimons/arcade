import type { Expedition } from './expedition'
import type { Vector2 } from './types'
import { moduleInstalled } from './equipment.ts'
import { CACHES, CORE_POSITION, PICKUPS, SOCKETS } from './stationDefinitions.ts'
import { SURVIVAL_PODS, podReleased } from './survivalPods.ts'
import { TERMINALS } from './terminals.ts'
import { recordAvailable } from './campaign.ts'
import { SURVEY_RADIUS, surveyPoint } from './survey.ts'

export type ContactKind = 'Haven' | 'Log' | 'Module' | 'Salvage' | 'Cell' | 'Socket' | 'Pod' | 'Core'
export interface SurveyContact { kind: ContactKind; pos: Vector2; locked?: boolean }

/** Only charted contacts may appear in the key. The canvas clip alone would
 * hide the mark but still disclose a pod or an upgrade in an unseen room. */
export function surveyContacts(s: Expedition, revealed = false): SurveyContact[] {
  const footprints = s.surveyed.map(surveyPoint)
  const contacts: SurveyContact[] = [{ kind: 'Haven', pos: s.campaign.haven }]
  function add(kind: ContactKind, pos: Vector2, locked = false) {
    if (revealed || footprints.some(p => (p.x-pos.x)**2 + (p.y-pos.y)**2 <= SURVEY_RADIUS**2)) {
      contacts.push({ kind, pos, locked })
    }
  }
  for (const { terminalId, pos } of TERMINALS) {
    if (terminalId && !s.campaign.records.includes(terminalId) && recordAvailable(s, terminalId)) add('Log', pos)
  }
  for (const item of PICKUPS) {
    if (!moduleInstalled(s, item.id)) add('Module', s.cargo?.[item.id]?.pos ?? item.pos)
  }
  for (const item of CACHES) {
    if (!s.caches.includes(item.id)) add('Salvage', s.cargo?.[item.id]?.pos ?? item.pos)
  }
  // Cells are interchangeable. A powered receiver can have its own cell
  // still loose when the pilot used a different reserve to bring it online.
  const used = new Set(Object.values(s.power))
  for (const socket of SOCKETS) {
    if (!used.has(socket.id)) add('Cell', s.cargo?.[socket.id]?.pos ?? socket.source)
    if (!s.power[socket.id]) add('Socket', socket.pos)
  }
  for (const pod of SURVIVAL_PODS) {
    if (!s.rescuedPods.includes(pod.id)) add('Pod', s.cargo?.[pod.id]?.pos ?? pod.pos, !podReleased(s,pod.id))
  }
  if (!s.core) add('Core', s.cargo?.core?.pos ?? CORE_POSITION)
  return contacts
}
