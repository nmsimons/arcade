import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { builtInStation } from '../src/games/hardVacuum/stationData.ts'
import { decode, diagnose, encode } from '../src/games/hardVacuum/studio/document.ts'
import { blankStation, place, addPath, move, remove, ref } from '../src/games/hardVacuum/studio/model.ts'

const home = {x:800,y:1000}, workshop = {x:2200,y:1000}
const copy = s => decode(encode(s))

test('the bundled Orison is a lossless, editable Studio document', () => {
  const raw = readFileSync(new URL('../src/games/hardVacuum/stations/Orison.station.json', import.meta.url),'utf8')
  const station = decode(raw)
  assert.equal(encode(station),raw)
  assert.deepEqual(station,builtInStation)
  assert.deepEqual(diagnose(station),[])
  assert.deepEqual([station.rooms.length,station.passages.length,station.circuits.length],[27,32,14])
})

test('build a station from nothing, connect its rooms, wire a door and remove it', () => {
  const s = blankStation()
  assert.equal(diagnose(copy(s)).length,1)
  place(s,'rooms',home)
  assert.deepEqual(s.spawn,home)
  assert.deepEqual(s.berths[0].pos,home)
  assert.deepEqual(diagnose(s),[])
  place(s,'rooms',workshop)
  assert.match(diagnose(s)[0].text,/detached/)
  addPath(s,'passages',[{...home},{...workshop}])
  assert.equal(s.passages[0].radiation,false)
  const door = place(s,'gates',{x:1500,y:1000})
  assert.equal(s.gates[0].h,s.passages[0].width)
  assert.equal(s.passages[0].gate,s.gates[0].id)
  assert.match(diagnose(s)[0].text,/power feed/)
  place(s,'circuits',{x:620,y:1120})
  s.circuits[0].gates.push(s.gates[0].id)
  assert.equal(s.circuits[0].id,s.objectives[0].id)
  assert.deepEqual(diagnose(copy(s)),[])
  remove(s,door)
  assert.equal(s.passages[0].gate,undefined)
  assert.deepEqual(s.circuits[0].gates,[])
  assert.deepEqual(diagnose(copy(s)),[])
})

test('moving a room with its contents shifts each end of a connection once', () => {
  const s=blankStation()
  const room=place(s,'rooms',home)
  place(s,'rooms',workshop)
  place(s,'berths',workshop)
  for(const kind of ['passages','routes'])addPath(s,kind,[{...home},{...workshop}])
  place(s,'circuits',{x:700,y:1100})
  move(s,room,40,0,true)
  for(const path of [...s.passages,...s.routes])assert.deepEqual(path.points,[s.spawn,workshop])
  assert.deepEqual(s.spawn,{x:840,y:1000})
  assert.equal(s.circuits[0].source.x,890)
  assert.deepEqual(diagnose(copy(s)),[])
  assert.throws(()=>remove(s,ref('berths')),/home berth/)
})

test('reject malformed station files while preserving editable unfinished geometry', () => {
  const s = blankStation()
  assert.throws(()=>copy({...s,version:2}),/version/)
  assert.throws(()=>copy({...s,spawn:{x:null,y:10}}),/flight points/)
  place(s,'rooms',home)
  assert.throws(()=>copy({...s,passages:[{rooms:['a','b'],points:[home]}]}),/passages/)
  assert.throws(()=>copy({...s,rooms:[{...s.rooms[0],id:'__proto__'}]}),/rooms/)
  s.spawn.x=4
  assert.match(diagnose(copy(s))[0].text,/floor clearance/)
})

test('preflight protects scripted campaign IDs while allowing sandbox experiments', () => {
  const draft=copy(builtInStation)
  draft.pickups.pop()
  assert.match(diagnose(draft)[0].text,/Restore Orison IDs/)
  draft.mission='sandbox'
  assert.deepEqual(diagnose(draft),[])
  draft.caches[0].sector='nonexistent'
  assert.deepEqual(diagnose(draft)[0].item,ref('caches'))
})

test('Relay connects one receiver to a vault door and its back-wall indicator', () => {
  const relay=decode(readFileSync(new URL('../src/games/hardVacuum/stations/Relay.station.json',import.meta.url),'utf8'))
  assert.deepEqual(diagnose(relay),[])
  assert.equal(relay.mission,'sandbox')
  assert.deepEqual(relay.circuits[0].gates,[relay.passages[0].gate])
  assert.equal(relay.labels[0].feed,relay.circuits[0].id)
})
