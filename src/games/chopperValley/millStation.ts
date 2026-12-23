import { isNight } from './daybook.ts'
import { riverside } from './district.ts'
import type { Controls, Flight } from './flight.ts'
import type { Journey } from './errands.ts'
import { craneDesk, handleCrane, openMill, operator, parkCrane, type Mill } from './lumber.ts'

const mill = riverside.sawmill
export const millDoor = { x: mill.x, y: mill.y + mill.d / 2, z: mill.lot.z }
export const controls = { x: mill.x + craneDesk.x, y: mill.y + craneDesk.y, z: mill.lot.z + 1.45 }
export const operatorSpot = { x: mill.x + operator.x, y: mill.y + operator.y, yaw: -Math.PI / 2 }
export const millFor = (f: Flight) => f.day?.shift?.orders.mill ?? f.practiceMill
export const signalling = (j?: Journey) => j?.period === 'mill' && j.inside === mill.lot && j.next === j.path.length

export const millClosed = isNight

export function inMill(f: Flight) {
  const p = f.pilot
  return f.rooms?.showing?.lot === mill.lot && f.rooms.contains(p.x, p.y, p.z, 0)
}

// The yellow mat is on the operator's side. Reaching over the switch
// cabinet, standing on the roof and walking past the shutter don't count.
export function atControls(f: Flight) {
  const p = f.pilot
  return p.mode === 'walking' && p.travel.mode === 'ground' && !f.carry && !f.conversation &&
    f.kit.place !== 'hands' && !f.kit.transfer && !f.hose.transfer && f.hose.place !== 'hands' &&
    Math.abs(p.x - operatorSpot.x) <= 1.04 && p.y >= controls.y + .53 &&
    p.y <= operatorSpot.y + .94 && inMill(f) && !millClosed(f)
}

export function operate(f: Flight, lift: Mill, input: Controls, dt: number) {
  const press = !!(input.action || input.interact)
  if (!lift.operating) {
    if (!press || input.chart || !atControls(f)) return
    lift.operating = true
    return
  }
  if (input.walk?.drop || !atControls(f)) {
    lift.operating = false
    return
  }
  if (input.chart) return
  if (lift.stage === 'done') {
    if (press || (lift.elapsed += dt) > 2.4) lift.operating = false
    return
  }
  handleCrane(lift, input.walk?.x ?? 0, input.walk?.y ?? 0, press, dt, input.actionHeld)
}

// Free flight uses the same switch and machinery without creating a
// season, touching a saved day or paying for a practice rack.
export function freeCrane(f: Flight, input: Controls, dt: number) {
  if (!f.practiceMill?.operating) {
    if (f.practiceMill) parkCrane(f.practiceMill, dt)
    if (!(input.action || input.interact) || !atControls(f) || input.chart || f.rider) return false
    if (!f.practiceMill || f.practiceMill.stage === 'done') f.practiceMill = openMill(Math.floor(f.time) % 4)
  }
  operate(f, f.practiceMill, input, dt)
  return true
}
