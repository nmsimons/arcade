import test from 'node:test'
import assert from 'node:assert/strict'
import { initialFlight, step, neutral } from '../src/games/chopperValley/flight.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { blocks, mainStreet, houses, hospitalGarden, gardenGate } from '../src/games/chopperValley/district.ts'
import { entrance } from '../src/games/chopperValley/admission.ts'
import { caseStop } from '../src/games/chopperValley/dispatchBay.ts'
import { zebra } from '../src/games/chopperValley/townPaving.ts'
import { firstMorning, startDay } from '../src/games/chopperValley/workingDay.ts'
import { neighbour, updateStaff } from '../src/games/chopperValley/staff.ts'
import { updateTraffic } from '../src/games/chopperValley/traffic.ts'
import { windsock } from '../src/games/chopperValley/crew.ts'
import { lots, cottageRooms } from '../src/games/chopperValley/lakeBuildings.ts'
import { walkAt, landing, roomAt } from '../src/games/chopperValley/buildings/walking.ts'
import { moorings } from '../src/games/chopperValley/lake.ts'
import { LiveMesh, Mesh, landingPad } from '../src/games/chopperValley/geometry.ts'
import { ground, obstruction, walkingHeight, skiff, pads, signalMast } from '../src/games/chopperValley/valley.ts'

test('in calm air the cloth folds under the hoop and stays still throughout the flight',()=>{
  const sock = (wind,time) => {
    const m=new Mesh()
    windsock(m,wind,time)
    const vertices=[]
    for(let i=0;i<m.data.length;i+=5){
      const [x,y,z,colour]=m.data.slice(i,i+4)
      if(colour===0xff531d||colour===0xfff6d6)vertices.push([x-signalMast.x,y-signalMast.y,z-signalMast.h])
    }
    return vertices
  }
  const calm=sock(0,0)
  assert.deepEqual(sock(0,24.37),calm)
  assert.ok(calm.every(([x])=>x>.49&&x<.89))
  const fold=calm.filter(([,,z])=>z< -2.33)
  assert.ok(fold.length>0)
  const width=points=>Math.max(...points.map(([x])=>x))-Math.min(...points.map(([x])=>x))
  assert.ok(width(fold)<.08)
  for(const direction of [-1,1]){
    const filled=sock(direction*4,0)
    assert.ok(filled.every(([x,,z])=>x*direction>.48&&z> -1))
    assert.ok(filled.some(([x])=>x*direction>2.66))
    assert.notDeepEqual(filled,sock(direction*4,.37))
  }
})

test('Blackwood has one small hospital sharing the painted H at Riverside Landing', () => {
  const medical=lots.filter(l=>['hospital','ward','ambulance','surgery'].includes(l.id))
  assert.deepEqual(medical,[houses.find(h=>h.use==='surgery').lot])
  const pad = pads.find(p => p.name === 'Riverside')
  const distance = Math.hypot(entrance.x - pad.x, entrance.y - pad.y)
  assert.ok(entrance.y < medical[0].y && distance > 26 && distance < 30)
  for (let y = 7; y <= entrance.y; y += .25)
    for (const dx of [-1, 0, 1]) assert.equal(walkingHeight(entrance.x + dx, y, 0), 0)
  assert.equal(pads.some(p=>p.name==='Riverside hospital'),false)
  assert.equal(ground(-86,36),0)
  const marked=[], corners=[]
  for(const pad of pads){
    const m=new Mesh()
    landingPad(m,pad)
    if(m.data.some((color,i)=>i%5===3 && color===0xfff7da)) marked.push(pad.name)
    else if(m.data.length){
      assert.equal(m.data.length,4*6*5)
      corners.push(pad.name)
    }
  }
  assert.deepEqual(marked,['Riverside'])
  assert.deepEqual(corners,['Fire lookout','Town green','Dam works','Lake shore','Freight depot','South cove','Spruce hollow','Fox ridge'])
  assert.equal(pads.filter(p=>p.surface==='roof').length,0)
})

test('the hospital garden rails enclose the lawn and leave the rear walk open to the dirt road', () => {
  const { left, right, back } = hospitalGarden
  const [gate, end] = gardenGate
  for (const edge of [left, right]) {
    for (let y = back + .5; y <= end; y += .4) assert.equal(obstruction(edge, y, .15), 1.1)
    assert.equal(obstruction((edge + gate) / 2, end, .15), 1.1)
  }
  for (let y = back + 1; y < 51; y += .25)
    assert.equal(obstruction(gate, y, .6), 0)
})

test('a quiet valley has identifiable people, vehicles and boats, with room to open both cab doors', () => {
  const f=initialFlight(),p=f.pilot
  assert.equal(f.traffic.length,0)
  assert.equal(new Set(f.staff.map(a=>a.profile.id)).size,f.staff.length)
  assert.equal(new Set(f.staff.map(a=>a.profile.name)).size,f.staff.length)
  assert.equal(f.staff.filter(a=>a.profile.visitor).length,4)
  for(const {profile} of f.staff) {
    assert.ok(profile.home.name&&profile.name&&profile.job&&profile.work.name)
    if(profile.car) assert.ok(f.parking.cars.some(c=>c.id===profile.car),profile.name)
  }
  Object.assign(p,{mode:'walking',focus:1})
  for(const car of f.parking.cars){
    const owners=f.staff.filter(a=>a.profile.car===car.id)
    assert.ok(owners.length,car.id)
    for(const side of [-1,1]){
      p.x=car.x+(car.length>5?car.length*.34:.41)*car.c
      p.y=car.y+(car.width+.56)*car.c*side
      p.z=car.z
      assert.ok(Math.abs(walkingHeight(p.x,p.y,car.z,f.parking)-p.z)<.22,car.id)
      assert.ok(obstruction(p.x,p.y,.32,f.parking)<.24,car.id)
      const hint=neighbour(f)
      for(const a of owners) assert.ok(hint.includes(a.profile.name),car.id)
    }
  }
  for(const boat of [skiff,...moorings]){
    const keeper=f.staff.find(a=>a.profile.boat===boat.id)
    assert.ok(keeper,boat.name)
    Object.assign(p,{x:boat.x-boat.w-.66,y:boat.y,z:boat.h})
    assert.ok(neighbour(f).includes(keeper.profile.name))
  }
})

test('the volunteer hall and Dale Motors side doors and shutters work directly from the street', () => {
  for(const b of [mainStreet.station,mainStreet.depot]){
    const {shutter}=b.lot.envelope
    const bay=walkAt(b.lot)(0).floor
    assert.equal(bay.doors.filter(d=>d.y>0&&d.outside).length,2)
    assert.ok(b.w*b.d<160)
    const offset = shutter.width/2-.55
    for(const door of [shutter.doorX,shutter.x,shutter.x-offset,shutter.x+offset]){
      const f=initialFlight(),p=f.pilot
      f.rooms=cottageRooms()
      Object.assign(p,{x:b.x-door,y:125.7,z:0,yaw:Math.PI/2,mode:'walking',focus:1})
      stand(p)
      const tick=y=>step(f,{...neutral(),walk:{x:0,y}})
      let open=false
      for(let i=0;i<550&&p.y<b.y-b.d/2+3;i++){
        tick(.38)
        open ||= f.rooms.open
      }
      assert.ok(open&&f.rooms.name,b.name+' '+door)
      assert.equal(f.rooms.cut?.lot,b.lot)
      for(let i=0;i<80;i++)tick(0)
      assert.equal(f.rooms.open,false)
      for(let i=0;i<380&&p.y>b.y-b.d/2-4;i++)tick(-.38)
      for(let i=0;i<80;i++)tick(0)
      assert.equal(f.rooms.open,false)
      assert.equal(f.rooms.cut,undefined)
      assert.ok(p.y<b.y-b.d/2-3.8)
    }
  }
})

test('Main Street uses the same doors, rooms and stair landings for visitors and the pilot', () => {
  for (const { name, lot } of blocks) {
    const site = walkAt(lot)
    for (let i = 0; i < site(0).floor.floors; i++) {
      const { floor, route } = site(i)
      const p = i ? landing(floor, -1) : floor.entry
      for (const r of floor.rooms) {
        const target = route(p, r, 2).at(-1)
        assert.ok(target, [name,i,r.name].join(' '))
        assert.equal(roomAt(floor,target), r.name, [name,i,r.name].join(' '))
      }
      if (i + 1 < site(0).floor.floors) assert.ok(route(p, landing(floor, 1)).length, name)
    }
    const f = initialFlight(), p = f.pilot, s = lot.turn ? -1 : 1
    const { entry } = site(0).floor
    f.rooms = cottageRooms()
    f.staff = []
    const roof = ground(lot.x,lot.y)
    Object.assign(p, {
      mode:'walking', focus:1, x:lot.x + s*entry.x, y:lot.y + s*(entry.y + 0.45),
      yaw:-s*Math.PI/2, z:lot.z,
    })
    stand(p)
    const walk = y => step(f,{...neutral(),walk:{x:0,y:s*y}})
    walk(0)
    for(let i=0; i<110 && !f.rooms.name; i++) walk(-1)
    assert.ok(f.rooms.name, [name,p.x,p.y,p.z].join(' '))
    assert.equal(f.rooms.cut.lot, lot)
    assert.ok(f.rooms.cut.mesh.data.length > 0, name)
    assert.equal(p.z, lot.z + 0.075)
    assert.equal(ground(lot.x,lot.y), roof)
    for(let i=0; i<100 && f.rooms.cut; i++) walk(1)
    assert.equal(f.rooms.cut, undefined, name)
    assert.equal(p.floor, undefined)
  }
})

test('Kit carries a stride around Dispatch and takes a gentle line to the flight cases', () => {
  const f = initialFlight()
  const kit = f.staff.find(a => a.profile.id === 'kit')
  let closest = Infinity, drift = 0, lead = 0
  for (let i = 0; i < 60 * 60; i++) {
    const { x, y, yaw } = kit
    f.time += 1 / 60
    updateStaff(f, 1 / 60)
    if (kit.trip.wait && !kit.trip.inside) break
    if (kit.trip.inside || kit.x > -19 || kit.y < 5) continue
    // Walk west along the front, then north up the side of the hangar.
    closest = Math.min(closest, Math.hypot(kit.x - caseStop.x, kit.y - 11.6))
    if (kit.y > 11.58) lead = Math.max(lead, -Math.sin(kit.yaw))
    if (kit.y < 8) drift = Math.max(drift, Math.abs(kit.x - caseStop.x))
    assert.ok(Math.abs(kit.yaw - yaw) < 2 / 60, 'gradual turn')
    assert.ok(Math.hypot(kit.x - x, kit.y - y) > .95 * kit.speed / 60, 'no hitch at a waypoint')
  }
  assert.ok(closest > .45 && closest < 1.2)
  assert.ok(lead > .05, 'looks into the turn before leaving the front path')
  assert.ok(drift > .12 && drift < .5)
  assert.ok(kit.trip.wait && Math.hypot(kit.x - caseStop.x, kit.y - caseStop.y) < .001)
})

test('Sylvie keeps her room key, takes the stairs, crosses twice and buys bread from June', () => {
  const f = initialFlight()
  f.rooms = cottageRooms()
  f.z = 120
  const a = f.staff.find(p=>p.profile.id === 'sylvie')
  const j = a.trip
  const kerbs = j.path.filter(p => p.crossing)
  assert.equal(kerbs.length, 4)
  for (const p of kerbs) {
    assert.ok(Math.abs(p.y - zebra.y) > zebra.approach, 'finish turning before the crossing')
    assert.ok(Math.abs(p.x - zebra.x) < zebra.halfWidth)
  }
  const june = f.staff.find(p=>p.profile.id === 'june')
  const m = new LiveMesh()
  const events = []
  let opened = 0, open = false, last = ''
  for (let i=0;i<60*230;i++) {
    const {x,y,z} = a
    f.time+=1/60
    updateTraffic(f,1/60)
    updateStaff(f,1/60)
    f.rooms.update(f,1/60)
    assert.ok(Math.hypot(a.x-x,a.y-y) < 0.027 && Math.abs(a.z-z)<0.09)
    if (!j.inside) {
      assert.ok(obstruction(a.x,a.y,.3) < .3, ['Obstacle',a.x,a.y].join(' '))
      if (a.crossing) for (const car of f.traffic) {
        if (Math.abs(car.y-a.y)>1.6) continue
        assert.ok(Math.abs(car.x-a.x) > car.length/2+.25)
      }
    }
    const place = j.stairs !== undefined ? 'stairs' : j.inside ? j.inside.id + j.level : a.crossing ? 'crossing' : 'street'
    if (last !== place) {
      events.push(place)
      last=place
    }
    if (i%3===0) {
      m.length=0
      f.rooms.draw(m,f)
      let used = false
      for (let k=0;k<m.length;k+=5) {
        const x = m.buffer[k], y=m.buffer[k+1]
        if ((Math.abs(x-325)<1.3 && Math.abs(y-132.5)<1.9)||(Math.abs(x-296)<1.3 && Math.abs(y-108.5)<1.9)) used=true
      }
      if (used && !open) opened++
      open=used
    }
    if (j.wait && j.inside === mainStreet.bakery.lot) {
      assert.ok(Math.hypot(a.x-june.x,a.y-june.y)<2.3)
      assert.equal(a.profile.name,'Sylvie Marin')
    }
    if (j.wait && j.inside === mainStreet.hotel.lot && i>2000) break
  }
  assert.deepEqual(events,['hotel1','stairs','hotel0','street','crossing','street','bakery0','street','crossing','street','hotel0','stairs','hotel1'])
  assert.ok(j.wait>0)
  assert.equal(opened,4)
})

test('stand in a hotel doorway, meet a guest, step away and let her finish the trip', () => {
  const f = initialFlight()
  const a = f.staff.find(p=>p.profile.id === 'sylvie')
  Object.assign(f.pilot,{mode:'walking',x:325,y:131.03,z:0,focus:1})
  let smallest=Infinity
  for (let i=0;i<60*50;i++) {
    updateStaff(f,1/60)
    smallest=Math.min(smallest, Math.hypot(a.x-f.pilot.x,a.y-f.pilot.y))
  }
  assert.ok(smallest > 0.68 && smallest < 1.5)
  assert.equal(a.speed,0)
  assert.match(neighbour(f),/^Sylvie Marin/)
  f.pilot.x+=2.1
  for(let i=0;i<60*3;i++) updateStaff(f,1/60)
  assert.ok(a.y < 129)
  f.pilot.mode='seated'
  assert.equal(neighbour(f),undefined)
})

test('on Day 1 Kit visits the loading bay and returns without crossing the yellow case aisle', () => {
  const f = startDay(firstMorning())
  const kit = f.staff.find(a => a.profile.id === 'kit')
  const start = { x: kit.x, y: kit.y }
  let visited = false
  for (let i = 0; i < 75 * 60; i++) {
    const { x, y } = kit
    f.time += 1 / 60
    updateStaff(f, 1 / 60)
    assert.ok(Math.hypot(kit.x - x, kit.y - y) < .03)
    assert.ok(kit.y < f.kit.y - 1.5)
    if (kit.trip.wait && Math.hypot(kit.x - caseStop.x, kit.y - caseStop.y) < .01) visited = true
    if (visited && kit.trip.next === kit.trip.path.length) break
  }
  assert.ok(visited)
  assert.ok(Math.hypot(kit.x - start.x, kit.y - start.y) < .01)
})
