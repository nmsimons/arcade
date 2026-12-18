import type { Frontage } from './frontage.ts'
import type { Structure } from './region.ts'
import type { Vector2 } from '../types'
import type { Operation } from './operation.ts'
import type { Mesh } from './mesh.ts'

export type Bay = Vector2 & { angle: number; id: string; truck?: number }
// A district can run the workshop without owning campaign objectives or a checkpoint.
export type ServiceState = Pick<Operation, 'jeep' | 'dock' | 'serviceTime' | 'garageHints' | 'flash' | 'messageTime' | 'savePending'> & {
  region: { garages: Bay[] }
  traffic: { models: { body: import('../civilianVehicles').CivilianVehicle }[] }
  progress: Pick<Operation['progress'], 'armor' | 'weapon' | 'serviced'>
  cues: { push(sound: 'armorPickup' | 'repairPickup'): void }
}
export const serviceSeconds = 1.9
export const truckDeck = 52

// In a frontage's local frame the entrance faces +Y. Reserve the full
// parcel in the editor, but collide only with the three workshop walls.
export function buildBay(b: Frontage, blocks: Structure[], vehicles: Structure[]): Bay {
  const { width: w, height: h, angle } = b
  const c = Math.cos(angle),
    s = Math.sin(angle)
  function pos(x: number, y: number) {
    return { x: b.x + w / 2 + x * c - y * s, y: b.y + h / 2 + x * s + y * c }
  }
  const id = b.kind + '@' + Math.round(b.x + w / 2) + ',' + Math.round(b.y + h / 2)
  if (b.kind === 'mobile') {
    const p = pos(0, 24 - h / 2)
    const truck = vehicles.length
    vehicles.push({ kind: 'mobile', x: p.x - 15, y: p.y - 24, width: 30, height: 48, angle, impactMaterial: 'metal' })
    return { ...pos(0, 24 + truckDeck - h / 2), angle, truck, id }
  }
  const depth = Math.min(56, h - 12)
  const back = pos(0, -depth / 2)
  blocks.push({ ...b, x: back.x - w / 2, y: back.y - (h - depth) / 2, height: h - depth, setback: b.setback + depth })
  const wing = (w - 52) / 2
  for (const side of [-1, 1]) {
    const p = pos(side * (26 + wing / 2), (h - depth) / 2)
    blocks.push({ ...b, kind: 'bayWall', x: p.x - wing / 2, y: p.y - depth / 2, width: wing, height: depth })
  }
  return { ...pos(0, (h - depth) / 2), angle, id }
}

// The ramp belongs to the truck. A shunt moves the usable bay as well.
export function bayPose(s: ServiceState, bay: Bay) {
  if (bay.truck === undefined) return bay
  const { pos, angle } = s.traffic.models[bay.truck].body
  return { x: pos.x - Math.cos(angle) * truckDeck, y: pos.y - Math.sin(angle) * truckDeck, angle: angle + Math.PI / 2 }
}
export function benefit(s: ServiceState, bay: Bay) {
  const p = s.progress
  if (!p.serviced.includes(bay.id)) {
    if (bay.truck === undefined && p.armor < 6) return 'Armor plate'
    if (bay.truck !== undefined && p.weapon < 2) return p.weapon === 0 ? 'Rapid loader' : 'High velocity'
  }
  return ''
}
export function service(s: ServiceState, dt: number) {
  const j = s.jeep,
    p = s.progress
  let dock: Bay | undefined
  for (const bay of s.region.garages) {
    const pad = bayPose(s, bay)
    const dx = j.pos.x - pad.x,
      dy = j.pos.y - pad.y
    if (Math.abs(dx) > 25 || Math.abs(dy) > 25) continue
    const c = Math.cos(pad.angle),
      sn = Math.sin(pad.angle)
    if (Math.abs(dx * c + dy * sn) <= 14 && Math.abs(dy * c - dx * sn) <= 16.01) {
      dock = bay
      break
    }
  }
  if (s.dock !== dock) {
    s.dock = dock
    s.serviceTime = 0
  }
  if (!dock || s.serviceTime >= serviceSeconds) return
  if (Math.hypot(j.vel.x, j.vel.y) > 12 || j.hitFlash > 0) {
    s.serviceTime = 0
    return
  }
  const upgrade = benefit(s, dock)
  if (!upgrade && j.health === p.armor) {
    s.serviceTime = serviceSeconds
    return
  }
  s.serviceTime += dt
  if (s.serviceTime < serviceSeconds) return
  if (upgrade) {
    p.serviced.push(dock.id)
    if (dock.truck === undefined) p.armor++
    else p.weapon++
  }
  s.garageHints = false
  s.flash = upgrade ? upgrade + ' installed · Armor restored' : 'Repairs complete'
  s.messageTime = 3
  j.health = p.armor
  s.cues.push(upgrade ? 'armorPickup' : 'repairPickup')
  s.savePending = true
}

// Cutaway workshop and folding truck deck share the service markings.
export function servicePad({ rect, solid }: Mesh, y: number, mobile: boolean) {
  const color = mobile ? 0xffad52 : 0x6ad7b1
  rect(-25, y - 25, 50, 50, 0x343e3b, 1.31)
  for (const side of [-1, 1]) {
    const x = side * 21
    rect(x - 2, y - 24, 4, 48, color, 1.42)
    rect(x * 0.57 - 3, y - 21, 6, 43, 0x56635d, 1.41)
    for (let i = 0; i < 4; i++) rect(x - 2, y + 4 + i * 5, 4, 2, 0x303832, 1.5)
    if (!mobile) solid(x - 2, y - 24, 4, 9, 13, 0xe9b660, 1)
  }
  rect(-21, y - 24, 42, 2, color, 1.45)
  // Shield for plating, twin cartridges for the weapons truck.
  if (mobile) {
    for (const x of [-6, 2]) {
      rect(x, y - 6, 4, 12, color, 1.6)
      rect(x + 1, y - 9, 2, 3, color, 1.6)
      rect(x - 1, y + 7, 6, 2, color, 1.6)
    }
  } else {
    rect(-8, y - 8, 16, 11, color, 1.6)
    rect(-6, y + 3, 12, 3, color, 1.6)
    rect(-3, y + 6, 6, 3, color, 1.6)
    rect(-2, y - 7, 4, 10, 0x35433e, 1.7)
  }
}

export function repairTruck(mesh: Mesh) {
  const { rect, solid } = mesh
  servicePad(mesh, truckDeck, true)
  for (const side of [-1, 1]) {
    for (const y of [-19, 6, 16]) solid(side * 13 - 2, y, 4, 8, 6, 0x252825)
    rect(side * 12 - 2, 21, 4, 8, 0x777869, 2)
  }
  solid(-13, -24, 26, 48, 10, 0x43504a, 3)
  solid(-13, -23, 26, 16, 15, 0xd38a38, 10)
  rect(-11, -20, 22, 5, 0x314545, 15.3)
  rect(-8, -11, 16, 2, 0xffce6b, 15.4)
  solid(-14, -5, 28, 29, 17, 0x73836d, 10)
  for (const x of [-13, 8]) for (let i = 0; i < 4; i++) rect(x, -4 + i * 7, 5, 5, 0x414e48, 17.2)
  rect(-6, 6, 12, 4, 0xf5d794, 17.4)
  rect(-2, 2, 4, 12, 0xf5d794, 17.4)
  rect(-6, 19, 12, 3, 0x333f35, 17.4)
}
