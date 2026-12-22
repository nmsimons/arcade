import type { Mesh } from '../geometry.ts'
import type { ServiceBay } from './inventory.ts'

// Record the full panel here. The entrance moves the glass and the
// bottom rail with it, clipping the raised section at the lintel.
export function rollerDoor(
  m:Mesh, bay:ServiceBay, x:number, y:number, z:number, outward:number,
) {
  const w = bay.width, h = bay.height
  const from = m.data.length
  const rail = Math.min(.112, h)
  if (h > rail) m.box(x-w/2,y-.035,z+rail,w,.07,h-rail,bay.panel)
  const glass = Math.min(.62,h-1.58)
  const pane = (w-.82)/3
  if(glass>0) for(const s of [-1,0,1]){
    m.box(x+s*(pane+.14)-pane/2,y+outward*.046-.012,z+1.58,pane,.024,glass,0x365360)
  }
  m.box(x-w/2,y-.061,z,w,.122,rail,0x716651)
  m.hinge(from, [x, y, z], 0)
}
