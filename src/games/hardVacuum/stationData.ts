import orison from './stations/Orison.station.json' with { type: 'json' }
import type { Vector2 } from './types'

export const districts = ['breach','freight','works','ring','refuge','heart'] as const
export type District = typeof districts[number]
export const mechanisms = ['anchorage','conveyor','press','extractor','distributor','induction','pump'] as const
export type MechanismKind = typeof mechanisms[number]
export type Rect = Vector2 & { w:number; h:number }
export type Passage = { rooms:string[]; gate?:string; width?:number; radiation?:boolean; points?:Vector2[]; outline?:Vector2[] }
export type Gate = Rect & {id:string; label:string; kind:string; color:string}
export type Room = Rect & {id:string; name:string; color:string; subtitle:string; outline:Vector2[]; debris?:number}
export interface Station {
  version:1
  name:string
  mission:'orison'|'sandbox'
  width:number
  height:number
  spawn:Vector2
  core:Vector2|null
  cradle:Vector2|null
  outerLock:Gate|null
  departure:Vector2[]
  regions:{id:District; name:string; rooms:string[]; bounds:number[]}[]
  rooms:Room[]
  passages:Passage[]
  gates:Gate[]
  circuits:{id:string; label:string; pos:Vector2; source:Vector2; gates:string[]; flags?:string[]}[]
  objectives:{id:string; title:string; detail:string; region:District; barriers:string[]}[]
  berths:{id:District; name:string; pos:Vector2; room:string; power?:string}[]
  routes:{from:District;to:District;gates:string[];points:Vector2[]}[]
  pickups:{id:string; pos:Vector2; label:string; detail:string; sector:string}[]
  caches:{id:string; pos:Vector2; sector:string; value:number}[]
  pods:{id:string; pos:Vector2; sector:string; label:string; locked:boolean; power?:string; value:number}[]
  banks:(Rect & {id:string;facing:number})[]
  bots:{id:string; kind:'tug'|'security'; power:string; home:Vector2; patrol:Vector2}[]
  emitters:{id:string; name:string; pos:Vector2; bodyRadius:number; coreRange:number; range:number; strength?:number}[]
  records:{id:string; title:string; speaker:string; text:string; pos?:Vector2; power?:string; optional?:boolean; activated?:boolean; room?:string; flag?:string; core?:boolean}[]
  signs:{region:District; lines:string[]; pos:Vector2; direction:Vector2}[]
  machines:(Vector2 & {kind:MechanismKind; feed:string; radius:number; scale?:number; reverse?:boolean})[]
  labels:{pos:Vector2; text:string; feed?:string; live?:string}[]
}

// Each test iframe gets its own immutable module graph. Take a snapshot
// before constructing any of the physics, survey, wiring or rendering caches.
export const builtInStation=orison as Station
export const stationTest=import.meta.env?.DEV && typeof window!=='undefined'
  ? window.frameElement?.getAttribute('data-station-test') : undefined
export const station:Station=stationTest ? JSON.parse(stationTest) : builtInStation
