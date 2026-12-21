import type { Mesh } from '../geometry.ts'
import type { ServiceBay } from './inventory.ts'

// One face for the closed building and for the moving shutter. Its windows
// travel up with the bottom rail and disappear behind the lintel.
export function rollerDoor(
  m:Mesh, bay:ServiceBay, x:number, y:number, z:number, outward:number, lift=0, cut=false,
) {
  const w = bay.width, h = cut ? .71 : bay.height
  const bottom = lift*bay.height
  if (bottom >= h) return
  m.box(x-w/2,y-.035,z+bottom,w,.07,h-bottom,bay.panel)
  const glass = Math.min(.62,h-bottom-1.58)
  const pane = (w-.82)/3
  if(glass>0) for(const s of [-1,0,1]){
    m.box(x+s*(pane+.14)-pane/2,y+outward*.046-.012,z+bottom+1.58,pane,.024,glass,0x365360)
  }
  m.box(x-w/2,y-.061,z+bottom,w,.122,Math.min(.112,h-bottom),0x716651)
}
