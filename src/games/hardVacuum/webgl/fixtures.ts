import { OUTER_LOCK } from '../campaignWorld.ts'
import type { Part, V3, Vector2 } from '../../model3d.ts'
import { bevel } from '../../model3d.ts'
import { box, prism } from '../objectModels.ts'
import type { Drive } from '../machinery.ts'
import type { FlightScene } from './scene.ts'
import { rotation } from './geometry.ts'

const tau = Math.PI*2
const steel='#7ac7b0', amber='#ffb66f', ice='#8bcfff'
const level=rotation([0,0,0])

// A circular track is an open mesh. Four strips form the two rims, the
// shoulder and the underside. No polygon fans span the central aperture.
function hoop(radius:number,width:number,depth:number,color:string,glow=false,segments=48):Part {
  const verts:V3[]=[], faces:number[][]=[], edges:[number,number,number][]=[]
  for(let i=0;i<segments;i++) {
    const a=tau*i/segments, x=Math.cos(a), y=Math.sin(a)
    for(const [r,z] of [[radius,-depth],[radius-width,-depth],[radius-width,depth],[radius,depth]]) {
      verts.push([x*r,y*r,z])
    }
    for(let j=0;j<4;j++) {
      const p=i*4, q=(i+1)%segments*4, k=(j+1)%4
      faces.push([p+j,p+k,q+k,q+j])
      edges.push([p+j,q+j,1],[p+j,p+k,i%6===0 ? .7 : 0])
    }
  }
  return {verts,faces,edges,at:[0,0,0],color,glow}
}

function hub(r:number,z:number,color:string,glow=false) {
  const ring=(radius:number)=>Array.from({length:12},(_,i)=>[radius*Math.cos(tau*i/12),radius*Math.sin(tau*i/12)] as const)
  return bevel(ring(r),ring(r*.76),color,z,z-8,glow)
}

const blades:Part[]=Array.from({length:10},(_,i)=>({
  ...prism([[20,-3],[62,10],[66,24],[55,29],[21,5]],5,steel,[0,0,0]),
  rotation:[.22,0,tau*i/10] as V3,
}))
const fan = [...blades,hub(24,-4,steel),hub(9,-13,'#abefdc',true)]
const cowl=[hoop(77,6,7,steel),hoop(26,3,6,steel)]
const lockDrum:Part[]=[hoop(56,8,7,steel),hoop(41,3,8,steel),hub(22,-5,steel),hub(12,-14,amber,true)]
for(let i=0;i<12;i++){
  const a=i*tau/12
  lockDrum.push({...box(24,7,7,[31*Math.cos(a),31*Math.sin(a),-1],steel),rotation:[0,0,a]})
  lockDrum.push({...box(10,8,14,[57*Math.cos(a),57*Math.sin(a),0],i%3===0 ? amber : steel,i%3===0),rotation:[0,0,a]})
}
const cart=[
  bevel([[-61,-19],[61,-19],[61,19],[-61,19]],[[-55,-14],[55,-14],[55,14],[-55,14]],ice,8,-8),
  ...[-1,1].flatMap(s=>[box(92,6,14,[0,26*s,1],ice),box(12,7,6,[28*s,26*s,-9],ice,true)]),
  ...[-36,-12,12,36].map(x=>box(14,20,8,[x,0,-12],ice)),
]
const head=[box(152,16,19,[0,8,0],amber),box(137,5,18,[0,1,-5],amber,true),
  box(68,25,16,[0,27,0],amber),box(41,42,12,[0,56,0],amber)]
const field=[hoop(99,6,3,'#ffcc71',true,24)]
const rotor=[hoop(216,19,7,'#ae9bea')]
const marker=[box(42,6,8,[0,0,0],'#d4b7ff',true)]
const piston=[box(94,28,12,[0,0,0],steel),box(94,6,4,[0,0,-8],steel,true)]

export function drawLock(scene:FlightScene,time:number,departing:boolean) {
  for(const side of [-1,1]) {
    const center={x:OUTER_LOCK.x+OUTER_LOCK.w/2,y:OUTER_LOCK.y+OUTER_LOCK.h/2+side*(OUTER_LOCK.h/2+73)}
    scene.structure(center,lockDrum,rotation([0,0,side*time*(departing ? .96 : .23)]),.46,5,.4)
  }
}

export type Machine = 'fan'|'press'|'cart'|'field'|'ring'|'pump'
export function drawMachine(scene:FlightScene,kind:Machine,pos:Vector2,drive:Drive,scale:number,reverse=false) {
  const {travel,light}=drive
  const opacity=.19+.19*light
  const depth={fan:24,press:19,cart:16,field:107*scale,ring:25,pump:34}[kind]
  const draw=(center:Vector2,parts:Part[],pose:Float32Array,alpha:number,z=depth)=>
    scene.structure(center,parts,pose,alpha,z,scale)
  if(light>0){
    const color=kind==='cart' ? ice : kind==='press' || kind==='field' ? amber : kind==='ring' ? '#af9bff' : steel
    const radius=kind==='ring' ? 265 : kind==='field' ? 169 : 133
    const pulse=kind==='press' ? .5-.5*Math.cos(travel*2.2) : .5+.5*Math.sin(travel*1.8)
    const source=kind==='cart' ? {x:pos.x-(reverse ? -1:1)*265*Math.cos(travel*.62),y:pos.y} : pos
    scene.pool(source,radius*scale,color,light*(.052+.055*pulse))
  }
  const direction=reverse ? -1 : 1
  switch(kind) {
    case 'fan':
      draw(pos,cowl,level,.24)
      draw(pos,fan,rotation([0,0,travel*1.24*direction]),opacity,30)
      break
    case 'press': {
      const gap=3+48*Math.pow(.5+.5*Math.cos(travel*2.2),2)
      for(const s of [-1,1]) draw({x:pos.x,y:pos.y+s*gap*scale},head,rotation([0,0,s>0 ? 0 : Math.PI]),opacity)
      break
    }
    case 'cart':
      draw({x:pos.x-direction*265*Math.cos(travel*.62),y:pos.y},cart,level,opacity+.07)
      break
    case 'field':
      for(let i=0;i<2;i++) draw(pos,field,rotation([0,travel*direction+i*tau/4,0]),opacity*.78)
      break
    case 'ring':
      draw(pos,rotor,level,.22)
      for(let i=0;i<8;i++) {
        const a=i*tau/8-travel*.31
        draw({x:pos.x+207*scale*Math.cos(a),y:pos.y+207*scale*Math.sin(a)},marker,rotation([0,0,a+Math.PI/2]),opacity,20)
      }
      break
    case 'pump':
      draw({x:pos.x,y:pos.y+85*scale*Math.cos(travel*2.4)},piston,level,opacity)
  }
}
