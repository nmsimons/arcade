import type { Station } from '../stationData'
import { builtInStation } from '../stationData.ts'
import { decode, encode } from './document.ts'

const prefix='hard-vacuum:station-studio:'
const active=prefix+'active'
const path=(key:string)=>prefix+'file:'+key
export const draftId=()=>crypto.randomUUID?.()??Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
export type Draft={key:string;station:Station}

export function saveDraft({key,station}:Draft){
  localStorage.setItem(path(key),encode(station))
  localStorage.setItem(active,key)
}
export function openDraft(key:string):Draft{
  const text=localStorage.getItem(path(key))
  if(!text)throw Error('This draft is no longer available.')
  return {key,station:decode(text)}
}
export function initialDraft():Draft{
  try{
    const key=localStorage.getItem(active)
    if(key)return openDraft(key)
  }catch{ /* Leave unreadable drafts untouched. File export still works. */ }
  return {key:draftId(),station:builtInStation}
}
export function listDrafts(){
  return Object.keys(localStorage).filter(k=>k.startsWith(path(''))).map(k=>{
    const key=k.slice(path('').length)
    try{return {key,name:openDraft(key).station.name}}
    catch{return {key,name:'Unreadable draft'}}
  })
}
type Handle={name:string;getFile:()=>Promise<File>;createWritable:()=>Promise<{write:(text:string)=>Promise<void>;close:()=>Promise<void>}>}
type Picker=Window & {showSaveFilePicker?:(options:{suggestedName:string})=>Promise<Handle>;showOpenFilePicker?:()=>Promise<Handle[]>}
export const picker=window as Picker
export type StationFile={handle:Handle;text:string}
export async function readStationFile(handle:Handle){
  const text=await (await handle.getFile()).text()
  return {station:decode(text),file:{handle,text}}
}
export async function writeStationFile(station:Station,current?:StationFile){
  const text=encode(station)
  const suggestedName=station.name.replace(/[^a-z0-9 _-]/gi,'').trim()+'.station.json'
  if(!picker.showSaveFilePicker&&!current){
    const url=URL.createObjectURL(new Blob([text],{type:'application/json'}))
    const a=document.createElement('a')
    a.href=url;a.download=suggestedName;a.click()
    setTimeout(()=>URL.revokeObjectURL(url),10000)
    return
  }
  const handle=current?.handle??await picker.showSaveFilePicker!({suggestedName})
  if(current && (await (await handle.getFile()).text())!==current.text)throw Error('This file changed on disk. Open it again or save a copy.')
  if(current?.text!==text){
    const writer=await handle.createWritable()
    await writer.write(text)
    await writer.close()
  }
  return {handle,text}
}
