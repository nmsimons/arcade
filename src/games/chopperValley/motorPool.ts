import { practiceCar } from './gym.ts'
import { forecourt } from './district.ts'

// The pilot's long roof and short bonnet are also traversal surfaces.
export const suv = {
  roof: 2.03, back: -2.09, front: .685, halfWidth: .788, bonnet: 1.162,
  frontJamb: -.205, frontHinge: .784, frontHandle: -.097,
  handleHeight: 1.012, insidePull: .778, outsidePull: .97,
  rearJamb: -1.17, rearHinge: -.246, rearHandle: -1.055,
  tailHinge: .604, tailHandle: -.125, loadHeight: .934,
}

// A flat locker just inside the tailgate supports the relay case.
// The cable reel sits ahead of it, clear of the two end grips.
export const hydroLocker = { x: -1.82, width: .394, top: 1.418, reel: -1.27 }

// These are vehicle identities, not space numbers. Owners can share keys
// and a vehicle keeps its identity and load when it leaves its usual bay.
export type Tray = 'flight'|'medical'|'canvas'|'tools'
function parkingSpace<K extends string>(id:K, name:string, x:number,y:number, c:number,
    color:number, body:Tray|number) {
  const length=typeof body==='number'?body:4.4
  const tray=typeof body==='string'?body:undefined
  const width=length>8 ? 1.15 : length>5 ? 1.03 : tray ? .95 : .89
  const height = length > 8 ? 3.26 : length > 5 ? 2.63 : tray === 'medical' ? 1.97 : tray ? 1.86 :
    id === 'campers' ? 2.05 : id === 'tools' ? 1.89 : 1.65
  const mass=length>8 ? 5.6 : length>6 ? 3.6 : length>5 ? 1.85 : tray?1:.77
  return {id,name,x,y,c,color,tray,length,width,height,mass}
}

const vehicles=[
  parkingSpace('service','Riverside service truck',-12,-.8,1,0xe8c68c,'flight'),
  parkingSpace('mill','Cole Timber',-24,-61.7,1,0x476177,'tools'),
  parkingSpace('pump','Vega Irrigation',113.5,16.6,-1,0x798352,'tools'),
  parkingSpace('aid','Hospital response truck',forecourt.right - 5.5,forecourt.bottom - 1.72,1,0xffedc8,'medical'),
  parkingSpace('herd','Rhodes Farm',54.4,96,-1,0x417b73,'canvas'),
  parkingSpace('workshop','Vale Tractor Repair',-70.3,-91.15,1,0x8d9999,'tools'),
  parkingSpace('felling','Logging truck',14,-487,-1,0x476177,'canvas'),
  parkingSpace('hydro','Blackwood Hydro',-658,64.2,-1,0x527893,'tools'),
  parkingSpace('wool','Shearing truck',42.3,502,-1,0x798352,'canvas'),
  parkingSpace('cafe','Bluebird wagon',-70.6,45,1,0x557f75,4),
  parkingSpace('campers','Climbers’ wagon',619,49,-1,0x953c4b,4),
  parkingSpace('freight','Depot car',42,612,-1,0x226058,4),
  parkingSpace('mechanic','Dale Motors truck',382.1,131.8,1,0xd2933a,'tools'),
  parkingSpace('engine','Volunteer fire engine',351,132,1,0xc64327,6.6),
  parkingSpace('guest','Blue saloon',298,113.25,-1,0x638593,4),
  parkingSpace('market','Market car',316,113.25,-1,0xb95436,4),
  parkingSpace('tools','Pike Hardware wagon',325,113.25,-1,0xf0d49d,4),
]
export type VehicleId = typeof vehicles[number]['id']

// Keep the optional prop last. Each ordinary bay has the same index in
// the parked models and the movable bodies, including after a collision.
const exercise=parkingSpace('practice','Training wagon',practiceCar.x,practiceCar.y,1,practiceCar.color,practiceCar.length)
export const bays = [...vehicles,exercise].map((bay,index)=>({...bay,index,training:bay===exercise}))

// Standing surfaces on equipment follow the same local coordinates when
// a truck leaves its bay. Preserve the clear floor around each load.
function trayHeight(id: VehicleId | 'practice' | undefined, x: number, y: number) {
  const b = Math.abs(y)
  if (b >= .725 || x < -2.073) {
    if (b >= .725 && (id === 'mechanic' || id === 'workshop')) return 1.482
    return 1.388
  }
  switch (id) {
    case 'service':
      if (x > -1.273 && x < -.586 && b < .668) return 1.54
      if (x > -1.9 && x < -1.319 && y < -.129 && y > -.558) return 1.627
      break
    case 'hydro':
    case 'pump': {
      if (id === 'hydro' && Math.abs(x - hydroLocker.x) < hydroLocker.width / 2 + .013 && b < .667)
        return hydroLocker.top
      if (id === 'pump' && x > -1.048 && x < -.712 && b < .667) return 1.486
      const r = id === 'pump' ? .313 : .272
      const offset = x - (id === 'pump' ? -1.452 : hydroLocker.reel)
      if (b < .52 && Math.abs(offset) < r) {
        const outer = r - (b < .48 ? .045 : 0)
        return 1.104 + r + Math.sqrt(Math.max(0, outer ** 2 - offset ** 2))
      }
      break
    }
    case 'mill':
      if (x >= -1.94 && x <= -.72 && b <= .596) return 1.468
      break
    case 'herd':
      if (Math.hypot(x + 1.077, b - .328) < .226) return 1.621
      break
    case 'workshop':
    case 'mechanic':
      if (x > -1.227 && x < -.709 && b <= .682) return 1.54
      if (id === 'workshop' && Math.hypot(x + 1.646, y - .07) < .336) return 1.33
      if (id === 'mechanic' && x > -1.94 && x < -1.3 && y > -.55 && y < -.16) return 1.324
      break
    case 'wool':
      if (x > -1.976 && x < -.717 && b < .584) return 1.632
      break
    case 'felling':
      if (x > -2.014 && x < -.718 && b < .708)
        return 1.688 + .043 * Math.abs(x + 1.386) / .65 - Math.max(0, b - .515) * 1.083
  }
  return 1.094
}

export function vehicleDeck(bay: { tray?: Tray; color: number; length: number; id?: VehicleId | 'practice' }, a: number, lateral: number) {
  if (bay.tray) {
    if (a > 1.07) return 1.085
    if (bay.tray === 'medical' && a >= .273 && a <= .529 && Math.abs(lateral) < .277) return 1.952
    if (a >= -.5) return 1.844
    if (bay.tray === 'medical') return 1.847
    return trayHeight(bay.id, a, lateral)
  }
  // Stand across the rungs like a grille. Following each gap under
  // a boot would make a crossing on top of the engine judder.
  if (bay.id === 'engine') {
    if (a > -3.05 && a < 1.401 && Math.abs(lateral) <= .389)
      return Math.abs(lateral) > .303 ? 2.616 : 2.59
    if (a > -3.05 && a < .581 && Math.abs(lateral - .651) < .08) return 2.601
    if (Math.abs(a - 1.8) <= .198 && Math.abs(lateral) < .726)
      return Math.abs(lateral) <= .26 ? 2.57 : 2.611
    if (a > 2.893) return 1.206
    return a > .854 ? 2.377 : 2.443
  }
  if (bay.id === 'campers' && a > -1.346 && a < .272 && Math.abs(lateral) < .56)
    return lateral > .2 ? 2.03 : 1.994
  if (bay.id === 'tools' && a > -1.707 && a < .74 && Math.abs(lateral) < .305) return 1.874
  if (bay.id === 'market') return a > .91 ? .949 : a < -1.385 ? .994 : 1.62
  const wagon = bay.color === 0x953c4b || bay.color === 0xf0d49d || bay.color === 0x557f75
  return bay.length > 8
    ? 2.95
    : bay.length > 5
      ? 2.443
      : a > 0.91 || (!wagon && a < -1.39)
        ? 0.949
        : wagon
          ? 1.629
          : 1.562
}
