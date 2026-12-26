import { highwayHalfWidth } from './townPaving.ts'
import type { Lot } from './buildings/inventory.ts'

// Blackwood's only road through the Cascades. Coordinates are metres south
// of Riverside. The far approach is simulated behind the mountain.
export const freightPad = { name: 'Freight depot', surface: 'gravel' as const, corners: true, x: 10, y: 591, z: 0 }
// The lane closes at 'end'. The bore itself runs on to 'back', behind the
// camera that follows the SUV out on the first evening.
export const tunnel = { x: 32, stop: 614, mouth: 644, end: 664, back: 688, farStop: 688, roof: 9 }
export const warehouse = { x: 59, y: 566, w: 6, d: 9.3, h: 6.4, rise:1.12 }
export const office = { x: 43, y: 620, w: 3.1, d: 4.2, h: 3.35, rise:.64 }
export const dock = { x: 51, y: warehouse.y, w: 2, d: 8.7, h: 1.04 }
const landing = { x: warehouse.x+warehouse.w+1.25, y: warehouse.y, w: 1.25, d: 1.87, h: dock.h }
export const loadingDecks = [dock, landing]
export const dockRamps = [
  { deck: dock, side: -1 }, { deck: dock, side: 1 }, { deck: landing, side: 1 },
].map(({deck,side})=>{
  const start=deck.y+side*deck.d
  return {x:deck.x, w:deck.w, h:deck.h, start, end:start+side*6.6}
})
export function freightHeight(x:number,y:number,fromZ:number) {
  for(const b of [warehouse,office]){
    const dx=Math.abs(x-b.x),dy=Math.abs(y-b.y)
    const edge=fromZ>b.h-b.rise-.45 ? .49 : 0
    if(dx<=b.w+edge && dy<=b.d+edge) return b.h-b.rise*dx/b.w
  }
  for(const b of loadingDecks) if(Math.abs(x-b.x)<=b.w && Math.abs(y-b.y)<=b.d) return b.h
  for(const r of dockRamps){
    if(Math.abs(x-r.x)>r.w) continue
    const t=(y-r.start)/(r.end-r.start)
    if(t>=0 && t<=1) return r.h*(1-t)
  }
}

function westFacing(b: typeof warehouse, z:number, use:'freight'|'signal'):Lot {
  return {
    id:'cabin', x:b.x, y:b.y, z, turn:Math.PI/2,
    envelope: { width:b.d*2, depth:b.w*2, eaves:b.h-z-b.rise, use, veranda:true,
      shutter: use==='freight' ? { x:0, width:4.2, height:3.75, doorX:-5.58, doorWidth:.96, panel:0xbabeb1 } : undefined,
    },
  }
}
export const receiving = { name: 'Freight depot', lot:westFacing(warehouse,dock.h,'freight') }
export const signalBox = { name: 'Tunnel control', lot:westFacing(office,0,'signal') }
export const pallets = [-3.43,3.8,5.23,6.51].map((offset,i) => ({
  x: 50.15,
  y: dock.y+offset,
  w: 0.58,
  d: 0.56,
  h: dock.h + (i===1 ? 1.97 : 1.14),
}))
export const heads = [27.8, 36.2]
export const signalY = tunnel.stop + 2
export const freightSolids = [
  warehouse, office, ...[...loadingDecks, ...pallets].map((b) => ({ ...b, deck: true })),
  ...heads.map((x) => ({ x, y: signalY, w: 0.13, d: 0.13, h: 4.85, pillar: true })),
  ...[-1, 1].map((s) => ({
    x: tunnel.x + s * 5.5,
    y: (tunnel.mouth + tunnel.end) / 2,
    w: 2.5,
    d: (tunnel.end - tunnel.mouth) / 2,
    h: tunnel.roof,
  })),
  { x: tunnel.x, y: tunnel.end + 0.2, w: 3, d: 0.2, h: tunnel.roof },
]
export function underPortal(x: number, y: number) {
  return y >= tunnel.mouth && y <= tunnel.end && Math.abs(x - tunnel.x) <= 8
}

// The inbound lane passes the receiving bays. Both directions use the
// centre of the bore, separating again before either stop line.
function ease(t: number) {
  const a = Math.max(0, Math.min(1, t))
  return a * a * (3 - 2 * a)
}
export function approachLane(y: number, inbound: boolean) {
  const split = ease((Math.abs(y - 651) - 13) / 18)
  const bay = inbound ? 11.4 * ease((34 - Math.abs(y - warehouse.y)) / 23) : 0
  return tunnel.x + (inbound ? 1.6 : -1.6) * split + bay
}
export const receivingLane = Array.from({ length: 69 }, (_, i) => [approachLane(532 + i, true), 532 + i])
// A single hard stand keeps the truck level alongside the dock. The
// turning tracks leading off the approach road are compacted gravel.
export const truckStand = { x:45, y:dock.y, w:4, d:6.4 }
export function onFreightPaving(x: number, y: number) {
  if (y < 532 || y > tunnel.end) return false
  return Math.abs(x - tunnel.x) <= highwayHalfWidth || (Math.abs(x-truckStand.x)<=truckStand.w && Math.abs(y-truckStand.y)<=truckStand.d)
}

type Passage = { y: number; s: number; length: number }
export type Aspect = 'red' | 'amber' | 'green'

// Each end has a protected entry window. If a breakdown or a landing
// delays the tail of the previous convoy, hold the opposing light at red.
export function tunnelLight(
  time: number,
  traffic: Passage[],
  inbound = false,
  pickup?: { x: number; y: number; z: number },
): Aspect {
  const phase = (time + (inbound ? 0 : 23)) % 46
  if (phase >= 14) return 'red'
  if (
    pickup &&
    pickup.z < 3 &&
    pickup.y > tunnel.stop + 4 &&
    pickup.y < tunnel.end &&
    Math.abs(pickup.x - tunnel.x) < 3.6
  )
    return 'red'
  for (const car of traffic) {
    if (car.y + car.length / 2 <= tunnel.stop || car.y - car.length / 2 >= tunnel.farStop) continue
    if (inbound ? car.s > 0 : car.s < 0) return 'red'
  }
  return phase < 11 ? 'green' : 'amber'
}
