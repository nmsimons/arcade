import type { Lot } from './buildings/inventory.ts'

export const watch = {
  x:-164,y:-124,base:42, deck:50.48, half:2.25, depth:1.92, edge:4.04, rail:3.89, gate:.77,
  eaves:2.77,rise:1.36,
}
export const towerLadder = {
  x:watch.x,y:watch.y+watch.edge+.22,dx:0,dy:-1,
  top:watch.deck,base:watch.base,ladder:true,
}
export const watchHouse = {
  name:'Fire lookout',
  lot: {
    id:'cabin',x:watch.x,y:watch.y,z:watch.deck,turn:0,
    envelope:{width:watch.half*2,depth:watch.depth*2,eaves:watch.eaves, use:'watch'},
  } as Lot,
}

// The washroom sits on the level shoulder east of the tower. Both
// doors face the path, well outside the rotor disc and the ladder gate.
export const washroom = {
  x: -155.5, y: -124, z: watch.base, w: 1.94, d: 1.6, eaves: 2.6, rise: .83,
}
export const washHouse: Lot = {
  id: 'cabin', x: washroom.x, y: washroom.y, z: washroom.z, turn: 0,
  envelope: {
    use: 'washroom', width: washroom.w * 2, depth: washroom.d * 2, eaves: washroom.eaves,
    windows: [-1, 1].map(s => ({ x: s * washroom.w, y: -.13, z: 1.82, turn: -s * Math.PI / 2, w: .98, h: .46 })),
  },
}

export const washPaths = [
  [[-165, -116.2], [-161.4, -117], [-157, -118.6], [washroom.x, -121.3], [washroom.x, -122.4]],
  [[washroom.x, -121.3], [-153, -121.5], [-152.5, -123.9], [-153, -126.35], [washroom.x, -126.7], [washroom.x, -125.6]],
]

// The deck extends beyond the braced legs. A climber can get under
// that lip at the foot, then walk all the way around the watch room.
export function towerHeight(x:number,y:number,fromZ:number) {
  const a=Math.abs(x-watch.x), b=y-watch.y
  const span=Math.max(a,Math.abs(b))
  const over = fromZ > watch.deck+2 ? .49 : 0
  if(a<=watch.half+over && Math.abs(b)<=watch.depth+over)
    return watch.deck+watch.eaves+watch.rise*(1-a/watch.half)
  if(span>watch.edge || fromZ<watch.deck-.44) return watch.base
  if(Math.abs(span-watch.rail)<.09 && (b<0 || a>watch.gate)) return watch.deck+1.02
  return watch.deck
}

// The old track climbs the outside of the spur from the tractor shed.
// It doubles back high on the north shoulder, clear of the steep east face.
// Heights are in the same metres as the survey, not offsets from the slope.
export const lookoutTrail = [
  [-99,-89,0],[-107,-93,0],[-112,-100,0],[-115,-111,0],[-113,-127,0],
  [-116,-136,.75],[-122,-146,3.8],[-121,-153,5.6],[-125,-163,8.4],
  [-126,-171,9.4],[-129,-177,10.9],[-135,-178,12.6],[-141,-173,15.4],
  [-142,-166,18.3],[-138,-158,21],[-140,-151,23],[-147,-148,25.6],
  [-154,-149,28.3],[-160,-151,30.1],[-169,-150,32.3],[-178,-146,35.4],
  [-182,-140,37.6],[-179,-134,40],[-179,-133,40.8],[-178,-127,41.5],
  [-175,-120,42],[-170,-116.7,42],[-165,-116.2,42],[towerLadder.x,towerLadder.y+.42,watch.base],
]
