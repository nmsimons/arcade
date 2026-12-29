import { at } from './buildings/axes.ts'
import { pitch, trailhead } from './northWoods.ts'
import type { Point } from './flight.ts'
import type { Cell, Mesh } from './geometry.ts'

// The camp track ends at registration. The last stretch to the river is on foot.
function tent(name:string,x:number,y:number,turn:number,body:number,cap:number) {
  const across = turn % 2 !== 0
  return { name,x,y,turn,body,cap,fly:true, w:across ? 1.38 : 1.06, d:across ? 1.06 : 1.38, h:1.36 }
}
export const campsites = {
  larch: tent('Larch pitch',633.4,22.1,0,0xbd4530,0xf99a44),
  otter: tent('Otter pitch',644.9,21.6,1,0x18726d,0x4caea4),
}
export const tents = [...Object.values(campsites), tent('Spruce pitch', pitch.x, pitch.y, 0, 0xdb641f, 0xffb935)]
const trailSign = { ...trailhead, w: .67, d: .12, h: 1.65 }
function picnic(x:number,y:number) {
  const table = { x,y,w:1.14,d:0.46,h:0.79,deck:true }
  return [table,...[-1,1].map(s=>({...table,y:y+s*.854,d:.182,h:.46}))]
}
const [table,...seats] = picnic(638.21,26.68)
export const campRoof = {
  x: table.x, front: table.y - 2.04, direction: 1, depth: 4.08, width: 4.64,
  back: 3.64, lip: 3.08, clearance: 2.77, posts: [table.x - 1.79, table.x + 1.79],
}
export const campPosts = campRoof.posts.flatMap(x => [-1, 1].map(sign => ({
  x, y: table.y + sign * 1.57, w: .094, d: .094, h: 3.24 - sign * .216, upgrade: 'shelter' as const,
})))
export const picnicSites=[...picnic(389,90.75), ...picnic(385.9,10.66)]
const packs = [{x:635.1,y:23.12},{x:643.8,y:23.35}].map(p=>({...p,w:0.26,d:0.22,h:0.67,deck:true}))
export const campSolids=[...tents,table,...seats,...packs,trailSign]
export const bunkhouse = { x: 631.85, y: 37.66, w: 3.15, d: 2.46, h: 4.12 }
export const lodgeDoor = (i: number) => ({ x: bunkhouse.x + 3.89, y: bunkhouse.y - .66 + i * 1.32, z: 0 })
export const campUpgrades = [
  ...campPosts,
  { x: table.x, y: table.y, w: campRoof.width / 2, d: campRoof.depth / 2,
    h: campRoof.back, driveThrough: true, canopy: true, upgrade: 'shelter' as const },
  { ...bunkhouse, rise: 1.27, upgrade: 'lodge' as const },
]
export const campPaths = [
  [[636.6,37.4],[636.75,32.64],[636,29.12],[635.8,25.86],[633.4,24]],
  [[636,29.12],[639.4,29.1],[641.74,27.52],[642.74,21.6]],
  [[627,59],[625.8,45],[627,35],[628,24],[626.4,15],[627,6],[628,1]],
  [[641.74,27.52],[645,29.76],[648.2,29.62]],
]

// The same four pitched panels supply the collision cross-section.
export function flyHeight(t:{w:number; d:number},x:number,y:number) {
  const across = t.w > t.d
  const u=Math.abs(across ? y : x), v=Math.abs(across ? x : y)
  const crown=1.36-0.11*Math.abs(v-0.8)
  if (u <= .24) return crown
  if (u <= .81) return crown+(0.78-crown)*(u-.24)/.57
  return Math.max(.12,.78-2.64*(u-.81))
}

function shelter(m:Mesh,t:typeof tents[number]) {
  const restore=m.transform,c=Math.cos(t.turn*Math.PI/2),s=Math.sin(t.turn*Math.PI/2)
  m.transform=([x,y,z])=>[t.x+x*c-y*s,t.y+y*c+x*s,z]
  m.box(-1.04,-1.34,0.015,2.08,2.68,.126,0x3b5553)
  const hoop=(y:number):Point[]=>{
    const z=1.36-.11*Math.abs(Math.abs(y)-.8)
    return [[-1.06,y,.13],[-.81,y,.78],[-.24,y,z],[.24,y,z],[.81,y,.78],[1.06,y,.13]]
  }
  const stations=[-1.38,-.8,0,.8,1.38].map(hoop)
  for(let i=1;i<stations.length;i++){
    const a=stations[i-1],b=stations[i]
    for(let j=0;j<5;j++) m.quad(a[j],b[j],b[j+1],a[j+1],j===2?t.cap:t.body)
  }
  const [a,b,c1,c2,d,e]=stations[0]
  m.quad(a,b,d,e,t.body)
  m.quad(b,c1,c2,d,t.body)
  // One unzipped vestibule, a dark inner tent and a bedroll catching daylight.
  const [l,sl,tl,tr,sr,r]=stations[4]
  const left:Point=[-.55,1.38,.135], right:Point=[.55,1.38,.135]
  m.quad(l,sl,tl,left,t.cap)
  m.quad(r,sr,tr,right,t.cap)
  m.quad([-.24,1.38,tl[2]],[.24,1.38,tr[2]],right,left,0x35444a)
  m.box(-.49,1.39,.142,.88,.096,.15,0x906d53)
  m.tube([-.4,1.448,.292],[.19,1.448,.292],.095,0xe5cf98,7)
  m.transform=restore
}

export function camp(cell:Cell) {
  const m=cell(table.x,table.y)
  m.material=8
  for (const t of tents) {
    const tent = cell(t.x, t.y)
    tent.material = 8
    shelter(tent, t)
  }
  // A timber fingerboard with a white and orange trail blaze.
  const { x, y } = trailSign
  const sign = cell(x, y)
  sign.material = 8
  sign.box(x-.07,y-.07,0,.14,.14,1.65,0x785132)
  sign.box(x-.67,y+.07,1.17,1.34,.05,.33,0x594230)
  sign.box(x-.52,y+.122,1.26,.3,.01,.15,0xf68b31)
  sign.box(x-.04,y+.122,1.30,.46,.01,.067,0xffefd1)
  sign.quad([x+.35,y+.132,1.22],[x+.55,y+.132,1.335],[x+.35,y+.132,1.45],[x+.35,y+.132,1.33],0xffefd1)
  for(const b of [table,...seats,...picnicSites]){
    const m=cell(b.x,b.y)
    m.material=8
    m.box(b.x-b.w,b.y-b.d,b.h-.083,2*b.w,2*b.d,.083,0xbc8955)
    for(const s of [-1,1])
      m.box(b.x+s*.79-.068,b.y-b.d+.045,.01,.136,2*b.d-.09,b.h-.09,0x73523a)
  }
  for(const [i,p] of packs.entries()){
    const color=i?0xc35f37:0x226967
    m.box(p.x-p.w,p.y-p.d,0.01,2*p.w,2*p.d,.56,color)
    m.box(p.x-.16,p.y-.21,.49,.32,.42,.18,color)
    m.tube([p.x-.29,p.y+.135,.546],[p.x+.29,p.y+.135,.546],.106,0xe8b84b,7)
  }
  m.box(table.x-.48,table.y-.26,.791,.59,.41,.012,0xede5be)
  for(const s of [-1,1]) m.cone(table.x+.53,table.y+s*.24,.791,.077,.083,.14,s>0?0xa44328:0x26525d,7)
}

export function setBreakfast(m: Mesh) {
  const saved = m.material
  m.material = 8
  const { x, y, h } = picnicSites[0]
  at(m, x, y, h + .008, 0, () => {
    m.sheet(-.25, -.16, 0, .46, .32, 0xffedc3)
    for (const side of [-1, 1]) {
      const a = side * .41, b = side * .15
      m.cone(a, b, 0, .071, .09, .197, 0xfffaf0, 10)
      m.cone(a, b, .05, .08, .087, .097, side === 1 ? 0x297f9c : 0xad4928, 10)
      m.cone(a, b, .197, .077, .077, .005, 0x482615, 10)
      m.cone(side * .11, 0, .003, .1, .093, .08, 0xc46a2b, 9)
      m.cone(side * .11, 0, .083, .093, .05, .053, 0xf4aa48, 9)
    }
  })
  m.material = saved
}
