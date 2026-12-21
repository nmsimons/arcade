import { practiceCar } from './gym.ts'

// These are vehicle identities, not space numbers. Owners can share keys
// and a vehicle keeps its identity and load when it leaves its usual bay.
export type Tray = 'flight'|'medical'|'canvas'|'tools'
function parkingSpace<K extends string>(id:K, name:string, x:number,y:number, c:number,
    color:number, body:Tray|number) {
  const length=typeof body==='number'?body:4.4
  const tray=typeof body==='string'?body:undefined
  const width=length>8 ? 1.15 : length>5 ? 1.03 : tray ? .95 : .89
  const height=length>8 ? 3.26 : length>5 ? 2.63 : tray ? 1.85 : 1.65
  const mass=length>8 ? 5.6 : length>6 ? 3.6 : length>5 ? 1.85 : tray?1:.77
  return {id,name,x,y,c,color,tray,length,width,height,mass}
}

const vehicles=[
  parkingSpace('service','Riverside service truck',-12,-.8,1,0xe8c68c,'flight'),
  parkingSpace('mill','Cole Timber',-24,-61.7,1,0x476177,'tools'),
  parkingSpace('pump','Vega Irrigation',113.5,16.6,-1,0x798352,'tools'),
  parkingSpace('aid','Hospital response truck',-94,45,1,0xffedc8,'medical'),
  parkingSpace('herd','Rhodes Farm',54.4,96,-1,0x417b73,'canvas'),
  parkingSpace('workshop','Vale Tractor Repair',-70.3,-91.15,1,0x8d9999,'tools'),
  parkingSpace('felling','Logging truck',14,-487,-1,0x476177,'canvas'),
  parkingSpace('hydro','Blackwood Hydro',-658,64.2,1,0x527893,'tools'),
  parkingSpace('wool','Shearing truck',42.3,502,-1,0x798352,'canvas'),
  parkingSpace('cafe','Bluebird wagon',-70.6,45,1,0x557f75,4),
  parkingSpace('campers','Climbers’ wagon',619,49,-1,0x953c4b,4),
  parkingSpace('freight','Depot car',42,612,-1,0x638593,4),
  parkingSpace('mechanic','Dale Motors truck',382.1,131.8,1,0xd2933a,'tools'),
  parkingSpace('engine','Volunteer fire engine',351,132,1,0xc64327,6.6),
  parkingSpace('guest','Blue saloon',298,113.25,-1,0x638593,4),
  parkingSpace('market','Market car',316,113.25,-1,0xb95436,4),
  parkingSpace('tools','Pike Hardware wagon',325,113.25,-1,0xf0d49d,4),
]
export type VehicleId = typeof vehicles[number]['id']

// Keep the optional prop last. Baked geometry, movable bodies, the
// shadow cache and the pilot's contacts all use the same bit per bay.
const exercise=parkingSpace('practice','Training wagon',practiceCar.x,practiceCar.y,1,practiceCar.color,practiceCar.length)
export const bays = [...vehicles,exercise].map((bay,index)=>({...bay,index,training:bay===exercise}))
