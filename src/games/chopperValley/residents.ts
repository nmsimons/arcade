import { visitors, type VisitorId } from './visitors.ts'
import { roundTurns } from './commute.ts'
import { caseStop } from './dispatchBay.ts'
import { sawStop } from './lumber.ts'
import { dock, receiving } from './blackwood.ts'
import type { VehicleId } from './motorPool.ts'
import { mainStreet as town, riverside as river, neighbours } from './district.ts'
import { cottages, type moorings } from './lake.ts'
import { watchHouse } from './lookout.ts'
import { campsites } from './camp.ts'
import { between, crossStreet, pause, roomWalk, street, thereAndBack, trail, visit, type Point, type Task, type Motion } from './errands.ts'
import type { Lot } from './buildings/inventory.ts'

const pi = Math.PI, north = -pi/2, south = pi/2, west = pi, east = 0
type BoatId = typeof moorings[number]['id'] | typeof import('./valley.ts').skiff.id
type Building = {name:string; lot:Lot}
type Address = {name:string;lot?:Lot; level?:number; room?:string; number?:number}
function hotel(room:number):Address {
  return {name:town.hotel.name+' '+(10+room),lot:town.hotel.lot,level:1,room:'Guest room',number:room-1}
}
export const shoreHomes = ['West Cottage','The Chalet','Pine Cottage','North Cabin','Birch Cottage'].map((name,i)=>({name,lot:cottages[i]}))

export type Outfit = 'crew'|'medic'|'ranch'|'local'|'hiker'
export type Profile = {
  id:string
  name:string
  home:Address
  job:string
  work:Address
  outfit:Outfit
  jacket:number
  car?:VehicleId
  boat?:BoatId
  visitor:boolean
  morning:()=>Point[]
}

// Occupation, address, uniform and first errand stay together. A shared
// work truck has one bay, even when two people have keys.
function person<I extends string>(id:I,name:string,home:Address,job:string,work:Address,
  outfit:Outfit,jacket:number,morning:()=>Point[],car?:VehicleId,boat?:BoatId):Profile & { id: I } {
  return {id,name,home,job,work,outfit,jacket,car,boat,morning,visitor:outfit==='hiker'}
}
const task = (action:string,face:number,motion:Motion,seconds=Infinity):Task=>[action,seconds,face,motion]
type Stop=[x:number,y:number,heading:number,doing:string,motion:Motion,seconds?:number]
function shift(building:Building,first: Stop,...rest: Stop[]) {
  // On a shift the next job is local to this floor. An exterior door
  // is only used when someone actually has to leave the building.
  const lot = building.lot
  const mark=([x,y]:Stop)=>({x,y})
  const job=([,,heading,doing,motion,seconds]:Stop)=>task(doing,heading+lot.turn,motion,seconds)
  let from=first
  const path=[pause(visit(lot,0,mark(from)).at(-1)!,...job(from))]
  for (const next of rest) {
    const walk=roomWalk(lot,0,mark(from),mark(next))
    path.push(...walk.slice(1,-1),pause(walk.at(-1)!,...job(next)))
    from=next
  }
  return path
}

function breakfast() {
  return thereAndBack([
    ...visit(town.hotel.lot,1,{x:-2.315,y:-1.371}).reverse(),
    street(325,127.4),...crossStreet(-0.72),street(331.5,115.58),
    street(301.3,115.58),street(301.3,111.18),street(296,111.18),
    ...visit(town.bakery.lot,0,{x:0.9,y:1.4}),
  ],task('Packing for a walk',town.hotel.lot.turn + 1.014,'list',9),task('Buying breakfast',east,'serve',12),
  task('Choosing a walk',town.hotel.lot.turn + 2.36,'read'))
}

function dispatch() {
  return thereAndBack([
    ...visit(river.hangar.lot,0,{x:-2.2,y:-.27}).reverse(),
    street(-17,11.6),street(caseStop.x,11.6),street(caseStop.x,caseStop.y),
  ],task('Writing the load sheet',north,'list',19),
  task('Checking the flight cases',west,'work',38),task('Logging the freight',north,'list'))
}

function post() {
  return between([
    ...visit(river.cottage.lot,0,{x:-1.78,y:-2.18}).reverse(),
    street(-60,68.5),street(-51.5,68.5),street(-51.5,53.42),street(-40,53.42),
    ...visit(river.store.lot,0,{x:-3.71,y:1.7}),
  ],task('Making coffee',north,'pour',81),task('Sorting letters',west,'work'))
}

function grazing() {
  return between([
    ...visit(neighbours.homestead.lot,0,{x:9.71,y:-.36}).reverse(),
    street(50,119),street(47,115),
    ...visit(river.stable.lot,0,{x:-7.04,y:-1.82}),
  ],task('Breakfast at home',west + neighbours.homestead.lot.turn,'eat',54),task('Checking the water trough',west,'repair'))
}

function dayWalk() {
  return between([
    ...visit(town.hotel.lot,1,{x:-2.315,y:3.989}).reverse(),
    street(325,127.38),...crossStreet(.52),street(331,115.56),
    street(328.35,115.56),street(328.35,110.84),
    ...visit(town.hardware.lot,0,{x:2.935,y:3.51})
  ],task('Checking the trail map',town.hotel.lot.turn + 2.36,'read',178),task('Looking for a stove fitting',west,'work'))
}

const routes = new Map<Profile,Point[]>()
export function routine(person: Profile) {
  if (!routes.has(person)) routes.set(person,roundTurns(person.morning()))
  return routes.get(person)!
}

export const people = [
  person('anita','Anita Bell',river.cottage,'Paramedic',river.surgery,'medic',0x26bbae,
    ()=>shift(river.surgery,[-5.5,-2.92,south,'Checking the trauma kits','work']),'aid'),
  person('hugh','Hugh Dale',neighbours.dale,'Motor mechanic',town.depot,'local',0xffbd41,
    ()=>shift(town.depot,[-2.1,-3.15,north,'Servicing a gearbox','repair']),'mechanic'),
  person('martin','Martin Pike',{...town.hardware,level:1,room:'Bedroom'},'Tool merchant',town.hardware,'local',0x248676,
    ()=>shift(town.hardware,[-2.81,4.1,east,'Pricing fittings','work',75],[4.33,1.1,east,'Checking the order','list']),'tools'),
  person('val','Val Osei',hotel(4),'Innkeeper',town.hotel,'local',0xa14928,
    ()=>shift(town.hotel,[4.05,-.43,south,'Checking the guest book','list',105],[6.02,.4,east,'Sorting the room keys','work'])),
  person('fran','Fran McKay',neighbours.fran,'Fire captain',town.station,'crew',0xf0bb32,
    ()=>shift(town.station,[3.75,-.08,east,'Inspecting the hose couplings','repair',142],[-2.13,-4.099,north,'Checking the crew list','list']),'engine'),
  person('nina','Nina Dale',neighbours.dale,'Grocer',town.produce,'local',0x597e99,
    ()=>shift(town.produce,[-3.015,3.02,east,'Counting the float','work',52],[3.04,1.4,east,'Sorting the apples','work']),'market'),
  person('ken','Ken Ito',shoreHomes[0],'Turbine mechanic',river.powerhouse,'crew',0xff8b2a,
    ()=>shift(river.powerhouse,[-3.28,4.01,south,'Taking a pressure reading','list',93],[-1.24,1,west,'Checking a bearing','repair']),'hydro','southBoat'),
  person('ray','Ray Moss',river.bunkhouse,'Faller',river.mess,'crew',0xeda412,
    ()=>shift(river.mess,[-1.9,.92,south,'Reading the felling plan','read']),'felling'),
  person('joy','Joy Rhodes',neighbours.homestead,'Shearer',river.shearing,'ranch',0xf49833,
    ()=>shift(river.shearing,[-4.89,.14,west,'Sharpening the shears','repair',102],[3.79,-3.57,east,'Checking fleece weights','list']),'wool'),
  person('lucia','Lucia Solis',neighbours.wharf,'Camp host',river.wharf,'local',0x46a3bd,
    ()=>shift(river.wharf,[1.72,1.02,south,'Checking the visitor book','list',130],[2.94,-1.01,north,'Taking a radio call','radio'])),
  person('kit','Kit Ward',{name:'Evie Bell’s couch',lot:river.cottage.lot,room:'Lounge'},'Loadmaster',river.hangar,'crew',0xff7327,dispatch,'service'),
  person('bo','Bo Ward',river.bunkhouse,'Aircraft mechanic',river.hangar,'crew',0xffc82b,
    ()=>shift(river.hangar,[2,1.55,south,'Overhauling the fuel pump','repair',73],[2.87,-1.61,north,'Checking the spares','list']),'service','dispatchBoat'),
  person('leon','Leon Cole',neighbours.cole,'Sawyer',river.sawmill,'crew',0xda4b1f,
    ()=>shift(river.sawmill,[sawStop.x,sawStop.y,north,'Setting the feed rollers','repair',84],[7.17,2.07,east,'Checking the blade sizes','list']),'mill'),
  person('ruth','Ruth Cole',neighbours.cole,'Kiln operator',river.kiln,'crew',0xe3ae30,
    ()=>shift(river.kiln,[2.65,3.4,east,'Testing the moisture','work',49],[-2.6,-.63,west,'Grading dry boards','list']),'mill'),
  person('sal','Sal Bell',river.cottage,'Doctor',river.surgery,'medic',0x3db4af,
    ()=>shift(river.surgery,[-5.33,-.25,north,'Filling a prescription','work']),'aid'),
  person('mel','Mel Hart',neighbours.hart,'Freight clerk',receiving,'local',0xe15039,
    ()=>between([trail(dock.x+.51,dock.y-3.43,dock.h),...visit(receiving.lot,0,{x:-5.58,y:3.19})],
      task('Matching crates to waybills',west,'list',34),task('Labelling parcels',east,'work')),'freight'),
  person('paz','Paz Vega',neighbours.orchard,'Irrigator',river.pump,'crew',0xffb923,
    ()=>shift(river.pump,[-1.61,-1.84,west,'Setting the irrigation clock','work',27],[.79,1,east,'Checking the pump','repair']),'pump'),
  person('art','Art Rhodes',neighbours.homestead,'Stockman',river.stable,'ranch',0xd75429,grazing,'herd'),
  person('lou','Lou Marshal',campsites.larch,'Birdwatching',{name:'Canyon trail'},'hiker',0xff7d1e,
    ()=>between([street(633.4,24),street(635.8,25.86),street(636,29.12),street(636.75,32.64),
      street(636.6,37.4),street(639,38),street(648.2,29.62),street(656,22),trail(656.48,18.9)],
      task('Checking the field guide',north,'read',64),task('Watching the rapids',north,'watch')),'campers'),
  person('oscar','Oscar Vale',river.ferryman,'Farm mechanic',river.harvester,'local',0xe67935,
    ()=>shift(river.harvester,[-2.06,-2.86,north,'Rebuilding a carburettor','repair']),'workshop'),
  person('evie','Evie Bell',river.cottage,'Postmistress',river.store,'local',0x57a7ad,post),
  person('willa','Willa Rhodes',neighbours.homestead,'Dairy farmer',river.dairy,'ranch',0xf78c22,
    ()=>shift(river.dairy,[-1.57,1.21,west,'Rinsing the pump','work',43],[-1.42,-2.1,west,'Testing the milk','list']),'herd'),
  person('jo','Jo Solis',neighbours.wharf,'Café cook',river.bakery,'local',0xe6642b,
    ()=>shift(river.bakery,[-3.71,-.89,west,'Cooking breakfast','work']),'cafe'),
  person('doug','Doug North',campsites.otter,'Climbing',{name:'Canyon trail'},'hiker',0x337887,
    ()=>between([street(642.77,21.6),street(642,25.2),street(640.66,25.35),street(638.6,25.23)],
    task('Packing the ropes',east,'work',23),task('Planning the climb',south,'read')),'campers'),
  person('miho','Miho Ito',shoreHomes[0],'Water surveyor',{name:'West jetty'},'crew',0xffbb31,
    ()=>between([...visit(shoreHomes[0].lot,0,{x:3.46,y:-2.39}).reverse(),
      trail(-1134,-273,26),trail(-1127,-269,26),trail(-1127,-264,25),trail(-1127,-243,24)],
    task('Making tea',north,'pour',42),task('Recording the water level',south,'list')),undefined,'surveyBoat'),
  person('nate','Nate Hart',neighbours.hart,'Fire observer',watchHouse,'ranch',0x27ac98,
    ()=>shift(watchHouse,[-.79,-.86,west,'Calling in the weather','radio',86],[1.08,-.66,east,'Plotting the wind on the fire map','list'])),
  person('robin','Robin Lee',hotel(2),'Hiking',town.hardware,'hiker',0xff7132,dayWalk),
  person('sylvie','Sylvie Marin',hotel(1),'Hiking vacation',town.bakery,'hiker',0xb84646,breakfast,'guest'),
  person('june','June Park',{...town.bakery,level:1,room:'Bedroom'},'Baker',town.bakery,'local',0x328d8b,
   ()=>shift(town.bakery,[2.8,1.4,west,'Serving breakfast','serve',114],[2.85,-3.89,north,'Checking the ovens','work'])),
]

export type ResidentId = (typeof people)[number]['id'] | VisitorId | 'eddie'
type Resident = Profile & { id: ResidentId }

// The story editor and free flight keep the original cast. Working days
// draw from the wider directory, with one mesh index per person.
export const directory: Resident[] = [...people]
for (const id of Object.keys(visitors) as VisitorId[]) {
  const { lodging, name, job, jacket } = visitors[id]
  const host = people.find(p => p.id === lodging)!
  directory.push({ ...host, id, name, job, jacket })
}
// Eddie travels with the survey crew. He doesn't replace a hotel guest.
directory.push(person('eddie', 'Eddie Mercer', { name: 'Survey crew trailer' }, 'Survey crew chief',
  { name: 'Logging camp' }, 'crew', 0xe4962f,
  () => [pause(street(-17, 11.6), 'Checking the survey map', Infinity, east, 'read')]))
export const profileFor = (id: string) => directory.find(p => p.id === id)!
