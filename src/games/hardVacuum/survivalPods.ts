import { station } from './stationData.ts'
import type { Expedition } from './expedition'
import type { RoomId } from './stationIds'
import type { Vector2 } from './types'

export const SURVIVOR_COUNT = station.pods.length
export const POD_RESCUE_CREDITS = 1000
export const POD_RESCUE_CREDITS_LABEL = POD_RESCUE_CREDITS.toLocaleString('en-US')
export const WARD_POD_BERTHS = station.banks
export const SURVIVAL_PODS = station.pods as (typeof station.pods[number] & {sector:RoomId})[]
export const survivalPod = (id?: string) => SURVIVAL_PODS.find(pod => pod.id === id)
export const podReleased = (s: Expedition, id: string) => {
  const pod = survivalPod(id)
  return !!pod && (!pod.locked || !!s.power[pod.power ?? 'ward-power'])
}
export const allSurvivorsAboard = (s: Expedition) => SURVIVAL_PODS.every(pod => s.rescuedPods.includes(pod.id))

/** Rescue custody, money and berth occupancy commit together at shutter seal. */
export function rescuePod(s: Expedition, id: string): boolean {
  if (!podReleased(s, id) || s.rescuedPods.includes(id)) return false
  s.rescuedPods.push(id)
  s.banked += POD_RESCUE_CREDITS
  if (s.cargo) delete s.cargo[id]
  return true
}
export function completeEvacuation(s: Expedition): boolean {
  const journey = s.campaign.journey
  if (s.complete || !s.core || !allSurvivorsAboard(s) || !journey?.departure || journey.index !== journey.points.length) return false
  s.complete = true
  return true
}

const rect = (x: number, y: number, w: number, h: number): Vector2[] => [
  { x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h },
]
// Open mouths, not solid rectangles underneath the pods: every released pod
// can be towed straight out without teleporting through its own cradle.
export const WARD_POD_HOUSINGS = WARD_POD_BERTHS.flatMap(b => [
  rect(b.x - 34, b.y - 29, 5, 58), rect(b.x + 29, b.y - 29, 5, 58),
  rect(b.x - 34, b.y - b.facing * 32 - 2, 68, 4),
])
