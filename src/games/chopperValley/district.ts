import { pilotCabin } from './pilotName.ts'
import { porchDoor, riversidePanes } from './buildings/glazing.ts'
import { bays, buildings, palette, type BuildingId, type Household, type Lot, type Pane } from './buildings/inventory.ts'

export const shopFront = { glass: 0.09, door: 0.235, pull: 0.346, half: 1.28, handle: 0.19 }

// Use the same openings for the outside and for the cutaway inside.
// Coordinates are relative to the front door, including across the road.
function streetWindows(use: BuildingId, w: number, d: number, h: number) {
  const panes: Pane[] = []
  const inn = use === 'hotel', workshop = use === 'depot' || use === 'station'
  for (const side of [-1,1]) {
    const flank = (y: number,z: number,wPane: number,height: number) =>
      panes.push({x:side*w/2,y,z,w:wPane,h:height,turn:-side*Math.PI/2})
    const end = (x:number, back: boolean,z: number,width: number,height: number) =>
      panes.push({x,y:back?-d/2:d/2,z,w:width,h:height,turn:back?Math.PI:0})
    if (workshop) {
      // High light above the work benches, clear of the raised door.
      for (const i of [-1,0,1]) flank(i*d/4,2.04,1.82,1.04)
      continue
    }
    if (inn) {
      // Lounge and dining room look out onto the green. Upstairs the
      // two east suites share a wall, with a wardrobe beside it.
      end(side*3.33,false,1,2.54,1.48)
      for (const back of [false,true]) end(side*3.33,back,4.12,2.18,1.54)
      for (const y of [-1,1]) {
        flank(y*d*.32,4.12,1.8,1.54)
        if (y>0 || side<0) {
          const aboveBooks = side > 0 && y > 0
          flank(y*d*.32, aboveBooks ? 2.02 : 1, 1.8, aboveBooks ? .84 : 1.48)
        }
      }
      // One high light per suite on the east and one over the west stairs.
      for (const y of side > 0 ? [-2.46, 2.46] : [0]) flank(y, 4.89, .95, .73)
    } else {
      const n = use==='hardware' ? 2 : 1
      const bay = (w/2 - shopFront.half - .57)/n
      for(let i=0;i<n;i++) end(side*(shopFront.half+.14+(i+.5)*bay),false,.62,bay-.14,2.02)
      if(use!=='produce') {
        for (const back of [false, true]) {
          const high = side > 0 && (back ? use === 'hardware' : use === 'bakery')
          end(side*w*.224, back, h/2 + (high ? 2 : .84), 1.78, high ? .686 : 1.47)
        }
        for(const y of [-1,0,1]) flank(y*d*.316,h/2+.84,1.58,1.47)
      }
      if (side > 0 && use === 'hardware') flank(d*.237,2.113,2.09,.816)
      else flank(d*.237,1.16,2.09,1.32)
    }
    const stock = use === 'hardware' || (use === 'produce' && side > 0)
    end(side*w*.27,true,stock ? 2.044 : 1.47,1.45,stock ? .812 : 1.02)
  }
  for (const p of panes) {
    p.transom = true
    // Keep the ground-floor shop displays free of a centre bar.
    p.mullion = p.w > 1.2 && (inn || p.turn !== 0 || p.z >= 2)
  }
  return panes
}

// Every address is the same object in the street survey, the facade
// renderer, the interior navigator and the residents' destinations.
function block<I extends BuildingId>(
  use: I, name: string, x: number, y: number, w: number, d: number, h: number,
  rise:number, gable:boolean, roof:number, wall:number,
) {
  const service = use === 'station' || use === 'depot'
  const shutter = service ? {
    ...bays[use === 'station' ? 'engine' : 'garage'],
    x: -1.15, doorX: w/2 - 1.92, doorWidth: 1.24,
    panel: use === 'station' ? 0xe8dcb9 : 0x46718a,
  } : undefined
  const windows = streetWindows(use,w,d,h)
  const lot: Lot = {
    id: use, x, y, z: 0, turn: y < 121 ? 0 : Math.PI,
    envelope: { width: w, depth: d, eaves: h, windows, ...(use==='hotel' ? {floors:2} : {}), shutter, shop: service ? undefined : shopFront },
  }
  return { use, name, x, y, w, d, h, rise, gable, roof, wall, windows, lot }
}

export const mainStreet = {
  bakery: block('bakery','June’s Bakery',296,102.6,9,11.8,6.05,2.12,true,0x924531,0xf1d8a2),
  produce: block('produce','Valley Produce',311.5,104,9,10,3.56,1.92,false,0x486856,0xc4884a),
  hardware: block('hardware','Pike Hardware',326,102.35,11.6,13.3,6.13,2.1,false,0x4f636b,0x75978c),
  hotel: block('hotel','Switchback Hotel',325,139.4,14.8,13.8,6.56,2.67,false,0x2c5a50,0xa36138),
  depot: block('depot','Dale Motors',389,139.9,9.2,9.9,3.63,1.75,false,0x576868,0xc9b58b),
  station: block('station','Volunteer Fire Hall',359,143,10,10.8,4.85,1.95,true,0x596563,0xb44a30),
}
export const blocks = Object.values(mainStreet)
export type Shop = typeof blocks[number]
export const overhang=.42
export function ridge(b: Shop,x:number,y:number) {
  const slope=b.gable ? Math.abs(x-b.x)/(b.w/2+overhang) : Math.abs(y-b.y)/(b.d/2+overhang)
  return b.h+b.rise*(1-slope)
}
export const flues=[mainStreet.bakery,mainStreet.hotel].map(b=>{
  const x=b.x-b.w*.26,y=b.y-b.d*.19
  return {x,y,w:.365,d:.355,h:ridge(b,x,y)+1.46,building:b,deck:true}
})

function range<I extends BuildingId>(
  use: string, name: string, plan: I, x: number, y: number, w: number, d: number, h: number,
  direction: 1 | -1 = 1,
) {
  const rearX = use === 'powerhouse' ? 4.75 : 0
  const lot:Lot = {
    id:plan, x, y, z:0, turn:direction === 1 ? 0 : Math.PI,
    household:use==='cottage'?'bell':use==='ferryman'?'vale':undefined,
    envelope:{width:w, depth:d, eaves:h, veranda:true, rearX,sideShutter:!porchDoor(use),windows:riversidePanes(use,w,d,rearX,h)},
  }
  return {use,name,x,y,w,d,h,lot,direction}
}

// Dispatch, the cabin and the hospital share Riverside Landing.
export function atRiverside(at: { x: number; y: number }, arrival: 'road' | 'air') {
  return Math.hypot(at.x, at.y) < (arrival === 'air' ? 35 : 42)
}

export const riverside = {
  sawmill: range('sawmill', 'Cole Timber', 'sawmill', -18, -72, 17, 17, 6),
  kiln: range('kiln', 'Drying Kiln', 'kiln', -33, -72, 9, 13, 4),
  hangar: range('hangar', 'Riverside Dispatch', 'hangar', -17, 6, 8, 6, 3.6),
  ferryman: range('ferryman', 'Vale House', 'cottage', 45, -38, 12, 8, 5),
  packing: range('packing', 'Vega Packing House', 'packing', 47, 40, 14, 9, 5),
  pump: range('pump', 'Irrigation Pump', 'pump', 110, 28, 7, 12, 4),
  surgery: range('surgery', 'Riverside Hospital', 'surgery', 3.5, 34, 19, 10, 5.1, -1),
  bakery: range('bakery', 'Bluebird Café', 'mess', -63, 38, 10, 7, 4.4),
  cottage: range('cottage', 'Bell Cottage', 'cottage', -60, 62, 11, 7, 4),
  store: range('store', 'Riverside Post Office', 'post', -40, 42, 10, 7, 4.1),
  bunkhouse: range('bunkhouse', 'Crew Quarters', 'bunkhouse', -43, 62, 9, 8, 4.3),
  orchard: range('orchard', 'Vega Orchard', 'produce', -107, 65, 12, 9, 4.4),
  stable: range('stable', 'Rhodes Stables', 'stable', 47, 106, 17, 10, 5.6),
  dairy: range('dairy', 'Rhodes Dairy', 'dairy', 48, 88, 9, 7, 4.1),
  harvester: range('harvester', 'Vale Tractor Repair', 'machinery', -75, -100, 13, 9, 4.2),
  grange: range('grange', 'Grange Hall', 'hall', 71, -83, 15, 8, 5),
  powerhouse: range('powerhouse', 'Blackwood Hydro', 'powerhouse', -658, 48, 13, 14, 5),
  mess: range('mess', 'Logging Camp Mess', 'mess', 10, -498, 14, 8, 5),
  shearing: range('shearing', 'South Muster Shed', 'shearing', 46, 511, 14, 11, 5.4),
  wharf: range('wharf', 'Canyon Camp Office', 'wharf', 637, 65, 14, 9, 4.5),
}
export const houses = Object.values(riverside)

// The covered doors face north across the access lane. Leave the east
// end of the forecourt open for the response truck and its drive.
const clinic = riverside.surgery
export const clinicFront = clinic.y - clinic.d / 2
export const forecourt = {
  left: clinic.x - clinic.w / 2, right: clinic.x + clinic.w / 2 + 4,
  top: 12.4, bottom: clinicFront - 7.25, driveY: 15,
}
export const onForecourt = (x: number, y: number) =>
  x >= forecourt.left && x <= forecourt.right && y >= forecourt.top && y <= clinicFront

// The rear door and the gap in the rails share a straight walk. Stop the
// lawn short of the village lane so people can pass along its shoulder.
export const hospitalGarden = {
  left: clinic.x - clinic.w / 2, right: clinic.x + clinic.w / 2,
  back: clinic.y + clinic.d / 2, depth: 7.8, gate: clinic.x, opening: 3,
}
export const gardenGate = [hospitalGarden.gate, hospitalGarden.back + hospitalGarden.depth]

function dwelling(household: Household,name:string,id:BuildingId,x:number,y:number,turn:number,metal:number,z = 0) {
  const lot: Lot={household,id,x,y,z,turn,metal}
  return {name,lot}
}
export const neighbours = {
  dale: dwelling('dale','Dale Cottage','cottage',403,100,0,palette.pine),
  cole: dwelling('cole','Cole House','cottage',277,147,Math.PI,palette.red),
  hart: dwelling('hart','Hart House','cottage',299,159,Math.PI,palette.blue),
  fran: dwelling('mckay','McKay Cabin','cabin',297,137,Math.PI,palette.pine),
  pilot: dwelling('pilot',pilotCabin,'cabin',-27,23,Math.PI,palette.blue),
  turnoff: dwelling('turnoff','Turnoff Cabin','cottage',-177,360,Math.PI,palette.iron,13),
  orchard: dwelling('vega','Vega Farm','farmhouse',-125,68,Math.PI,palette.pine),
  homestead: dwelling('rhodes','Rhodes Farm','farmhouse',50,128,Math.PI,palette.red),
  wharf: dwelling('solis','Solis Cottage','cottage',611,34,0,palette.blue),
}
const {width,depth,eaves}=buildings.cabin
neighbours.pilot.lot.envelope={width,depth,eaves,use:'pilot'}
export const turnoff = neighbours.turnoff.lot
// A natural gap in the trees west of the driveway, outside the pad network.
export const weddingArch = { x: 628.36, y: 3.42, half: 3.43 }
export const weddingChairs = [-1, 1].flatMap(side => [7, 8.65].flatMap(y =>
  [1.85, 2.77].map(offset => ({ x: weddingArch.x + side * offset, y }))))
export const porchSwing = { x: turnoff.x - 3.22, y: turnoff.y - 4.79, w: .87, d: .37, h: turnoff.z + 1.09 }
export const cabinClearing = { x: turnoff.x - 22, y: turnoff.y - 12, z: turnoff.z }
export const cabinPad = { ...cabinClearing, name: 'Turnoff Cabin' }
export const cabinMast = { x: cabinClearing.x + 8, y: cabinClearing.y + 8, w: .15, d: .15, h: turnoff.z + 5.6 }
export const inCabinClearing = (p: { x: number; y: number }) =>
  (p.x - cabinClearing.x) ** 2 + (p.y - cabinClearing.y) ** 2 < 16 ** 2
export const pullUpBar = { x: turnoff.x + 8, y: turnoff.y - 6.8, z: turnoff.z, height: 2.32, half: 1.14 }
export const dipBars = { ...pullUpBar, x: pullUpBar.x + 2.42, height: 1.32, half: .34 }
export const mailbox = { x: 19.7, y: 390, w: .32, d: .19, h: 1.36 }
export const homes = Object.values(neighbours).map(home=>home.lot)
// The green between the crossing and the river stays clear in the middle.
// The path follows its edge to a picnic spot, then down to the water.
export const riverWalk = [
  [[348.3,119.5],[348.3,110],[351,106.4],[358.8,105.5],[370.8,106.2],[377.7,103.5],
    [381,98.7],[382,94],[381.3,88.4],[377,83],[374.6,78],[374.4,72],[377,67],
    [383.4,59.8],[386,53.8],[385.4,48],[382,42],[374,34.6],[371.8,29.6],
    [373.4,24.5],[380.1,16.6],[381.4,12.4],[380,7]],
  [[336,106],[337,98],[340,91],[344,85.5],[348,84],[357,81.5],[367.5,81.8],[377,83]],
  [[382,94],[386,94],[389,93]],
]
export const homePaths = [
  [[403,103.8],[403,107.1],[400,110.4],[400,119]],
  [[297,133.4],[296.5,130],[294,126],[294,123]],
  [[277,143.2],[277,140],[281,137],[286,137]],
  [[299,155.1],[298,150.8],[295,148.6]],

  [[325,128],[325,121]],
  [[325,132.5],[325,127.4],[334.3,127.4],[334.3,121]],
  [[334.3,121],[334.3,117],[333,115.58],[296,115.58],[296,108.5]],
  [[390,130],[387,134.96]],
  [[-125,63.52],[-125,60.4],[-121,56.44],[-118,53]],
  [[-125,60.4],[-119,60.2],[-114,61],[-111,58.5],[-107,58.5]],
  [[50,123.51],[50,119],[47,115],[47,111]],
  [[50,119],[40,120],[35,119],[32,116],[29,113]],
  [[611,37.75],[611,41.7],[615,44],[625,44]],
]
