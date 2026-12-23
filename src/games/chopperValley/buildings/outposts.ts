import { receiving, warehouse, office } from '../blackwood.ts'
import { lettering } from '../lettering.ts'
import { rollerDoor } from './shutter.ts'
import type { Mesh } from '../geometry.ts'
import type { Lot } from './inventory.ts'
import { watch, watchHouse, washroom, washHouse } from '../lookout.ts'
import { outpostPanes } from './glazing.ts'
import { at, cream, entry, roof, windowUnit } from './structure.ts'

function windows(m: Mesh, lot: Lot) {
  for (const pane of outpostPanes(lot.envelope!) ?? [])
    at(m, pane.x, pane.y, 0, pane.turn, () => windowUnit(m, 0, pane.z, pane.w, pane.h))
}

// The posts, ladder and platform stay in the landscape when the cabin
// cuts away. The broad band of glass is the lookout's working sightline.
export function watchCabin(m: Mesh) {
  const {x,y,deck,half,depth,eaves,rise}=watch
  const width=half*2
  const cedar=0xa35032, metal=0xb64b2d
  m.material=8
  at(m,x,y,deck,0,()=>{
    m.box(-half,-depth,0,width,2*depth,eaves,cedar)
    for(let i=0;i<4;i++){
      const angle=i*Math.PI/2
      const side=i%2 ? 2*depth : width
      at(m,-Math.sin(angle)*half,Math.cos(angle)*depth,0,angle,()=>{
        if(!(i%2)) entry(m,0,0x447172)
        m.box(-side/2-.055,.005,eaves-.2,side+.11,.132,.114,cream)
      })
    }
    windows(m, watchHouse.lot)
    roof(m,width,2*depth,eaves,rise,'gable',cedar,metal)
  })
}

export function hoistHouse(m: Mesh,l: Lot) {
  m.material=8
  at(m,l.x,l.y,l.z,0,()=>{
    const concrete=0xb5ab94
    m.box(-2.9,-2,-.06,5.8,4,3.84,concrete)
    m.box(-3.4,-2.42,3.76,6.8,4.84,.30,0xaf492d)
    for (const side of [-1, 1])
      at(m,0,side*2,0,side < 0 ? Math.PI : 0,()=>entry(m,0,0x435967))
    windows(m,l)
  })
}

export function trailWashroom(m: Mesh) {
  const { x, y, z, w, d, eaves, rise } = washroom
  const wood = 0x9c603c
  m.material = 8
  at(m, x, y, z, 0, () => {
    m.box(-w, -d, -.06, w * 2, d * 2, eaves + .06, wood)
    for (const side of [-1, 1]) {
      at(m, 0, side * d, 0, side < 0 ? Math.PI : 0, () => {
        entry(m, 0, 0x447172)
        for (const s of [-1, 1]) {
          m.box(s * (w - .1) - .06, .003, 0, .12, .018, eaves, cream)
          for (let i = 0; i < 4; i++) m.box(s * (.81 + i * .25), .01, 0, .033, .028, eaves, 0x81452b)
        }
      })
    }
    for (const pane of washHouse.envelope!.windows!)
      at(m, pane.x, pane.y, 0, pane.turn, () => windowUnit(m, 0, pane.z, pane.w, pane.h))
    roof(m, w * 2, d * 2, eaves, rise, 'gable', wood, 0x386859)
    m.box(1.15, -1.04, eaves, .16, .16, .97, 0x475657)
    m.box(1.1, -1.09, eaves + .94, .26, .26, .09, 0x2b423e)
    m.box(.76, d + .024, 1.33, .87, .09, .51, 0x28554b)
    at(m, 1.2, d + .125, 1.416, Math.PI, () => lettering(m, 'WC', 0, 0, 0, .067, 0xfff5da))
  })
}


// The depot faces the pull-in. Its sign is on the gable, visible on
// approach from the valley. The signal box looks out along the bore.
export function freightBuilding(m:Mesh,lot:Lot) {
  const isDepot = lot===receiving.lot
  const {x,y,w,d,rise}=isDepot ? warehouse : office
  const {eaves:h,shutter:bay}=lot.envelope!
  const paint=isDepot ? 0x984e34 : 0xbc7442
  const fir=0x28574e
  m.material=8
  at(m,x,y,lot.z,lot.turn,()=>{
    m.box(-d,-w,0,2*d,2*w,h,paint)
    roof(m,2*d,2*w,h,rise,'long',paint,fir)
    at(m,0,w,0,0,()=>{
      entry(m,bay?.doorX??0,bay?.panel??fir)
      if(bay){
        m.box(bay.x-bay.width/2-.13,.015,0,bay.width+.26,.105,bay.height+.13,cream)
        rollerDoor(m,bay,bay.x,.16,.025,1)
      }
    })
    at(m,0,-w,0,Math.PI,()=>entry(m,0,fir))
    windows(m, lot)
  })
  if(isDepot){
    m.box(x-4.28,y-d-.164,4.11,8.56,.142,1.14,fir)
    lettering(m,'FREIGHT',x,y-d-.177,4.26,.16)
  }
}
