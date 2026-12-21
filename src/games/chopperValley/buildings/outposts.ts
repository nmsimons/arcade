import { receiving, warehouse, office } from '../blackwood.ts'
import { lettering } from '../freightYard.ts'
import { rollerDoor } from './shutter.ts'
import type { Mesh } from '../geometry.ts'
import type { Lot } from './inventory.ts'
import { watch } from '../lookout.ts'
import { at, cream, entry, roof, windowUnit } from './structure.ts'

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
        if(i%2) windowUnit(m,0,.99,side-.44,1.48)
        else {
          entry(m,0,0x447172)
          for(const s of [-1,1]) windowUnit(m,s*1.39,.99,1.32,1.48)
        }
        m.box(-side/2-.055,.005,eaves-.2,side+.11,.132,.114,cream)
      })
    }
    roof(m,width,2*depth,eaves,rise,'gable',cedar,metal)
  })
}

export function hoistHouse(m: Mesh,l: Lot) {
  m.material=8
  at(m,l.x,l.y,l.z,0,()=>{
    const concrete=0xb5ab94
    m.box(-2.9,-2,-.06,5.8,4,3.84,concrete)
    m.box(-3.4,-2.42,3.76,6.8,4.84,.30,0xaf492d)
    for (let i=0;i<4;i++) {
      const angle=i*Math.PI/2
      at(m,-Math.sin(angle)*2.9,Math.cos(angle)*2,0,angle,()=>{
        if(i%2) windowUnit(m,0,1.44,3.56,1.72)
        else {
          entry(m,0,0x435967)
          for(const s of [-1,1]) windowUnit(m,s*1.76,1.44,1.65,1.72)
        }
      })
    }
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
        for(const u of [4.4,7.11])windowUnit(m,u,1.23,2.19,1.3)
      }else for(const s of [-1,1])windowUnit(m,2.32*s,1.02,2.46,1.31)
    })
    at(m,0,-w,0,Math.PI,()=>{
      entry(m,0,fir)
      if(isDepot) for(const u of [-6,-3,3,6])windowUnit(m,u,2.35,2.18,.96)
    })
    for(const s of [-1,1])at(m,s*d,0,0,-s*Math.PI/2,()=>{
      if(bay){
        for(const u of [-3.61,0,3.61])windowUnit(m,u,1.18,2.86,1.36)
      }else windowUnit(m,0,1.02,4.68,1.31)
    })
  })
  if(isDepot){
    m.box(x-4.28,y-d-.164,4.11,8.56,.142,1.14,fir)
    lettering(m,'FREIGHT',x,y-d-.177,4.26,.16)
  }
}
