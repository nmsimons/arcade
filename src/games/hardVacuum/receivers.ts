import type { Rock, TetherBody, Vector2 } from './types'

export const RECEIVER_HALF_GAP = 66
export const RECEIVER_HALF_HEIGHT = 24
export const RECEIVER_PLATE_WIDTH = 12

export function receiverPlates(pos: Vector2): Vector2[][] {
  return [-1,1].map(side => {
    const x=pos.x+(side<0 ? -RECEIVER_HALF_GAP-RECEIVER_PLATE_WIDTH : RECEIVER_HALF_GAP)
    const y=pos.y-RECEIVER_HALF_HEIGHT
    return [{x,y},{x:x+RECEIVER_PLATE_WIDTH,y},{x:x+RECEIVER_PLATE_WIDTH,y:y+RECEIVER_HALF_HEIGHT*2},{x,y:y+RECEIVER_HALF_HEIGHT*2}]
  })
}

// Reuse the same polygons in every door snapshot. The flight renderer can
// skip painting their rectangular footprints without changing contact or clips.
export function receiverHardware(positions:readonly Vector2[]) {
  const plates=positions.flatMap(receiverPlates)
  const cells=positions.map(({x,y})=>[
    {x:x-10,y:y-15},{x:x+10,y:y-15},{x:x+10,y:y+15},{x:x-10,y:y+15},
  ])
  return {plates,cells,modelColliders:new Set([...plates,...cells])}
}

/** The cell must clear the inner plate edges and enter their vertical span.
 * Nothing outside this physical aperture is pulled toward the receiver. */
export function betweenReceiverPlates(cell: Pick<TetherBody,'pos' | 'radius'>, receiver: Vector2) {
  return Math.abs(cell.pos.x-receiver.x)+cell.radius <= RECEIVER_HALF_GAP && Math.abs(cell.pos.y-receiver.y) <= RECEIVER_HALF_HEIGHT
}

/** Align by the shortest arc even after several minutes of free spin. Keep
 * the angle continuous so interpolated frames never wind back a full turn. */
export function seatCell(cell:Rock, target:Vector2, dt:number) {
  const settle=1-Math.exp(-7*dt), damping=Math.exp(-12*dt), turn=1-Math.exp(-18*dt)
  cell.pos.x+=(target.x-cell.pos.x)*settle
  cell.pos.y+=(target.y-cell.pos.y)*settle
  cell.vel.x*=damping
  cell.vel.y*=damping
  for(let i=0;i<3;i++){
    const angle=cell.rot[i]
    cell.rot[i]-=Math.atan2(Math.sin(angle),Math.cos(angle))*turn
  }
  return Math.hypot(cell.pos.x-target.x,cell.pos.y-target.y)<7 && Math.hypot(cell.vel.x,cell.vel.y)<15
}
