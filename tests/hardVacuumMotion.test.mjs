import { resolveCircleInCavern } from '../src/games/hardVacuum/worldGeometry.ts'
import assert from 'node:assert/strict'
import test from 'node:test'
import { freshExpedition, freshRuntime, parseExpedition, SOCKETS, stepExpedition } from '../src/games/hardVacuum/expedition.ts'
import { FlightMotion } from '../src/games/hardVacuum/flightMotion.ts'
import { motorDrive } from '../src/games/hardVacuum/machinery.ts'
import { SimulationClock, SIMULATION_STEP } from '../src/games/hardVacuum/simulationClock.ts'
import { makeRockMesh, rotX, rotY, rotZ, normalize3, cross3 } from '../src/games/hardVacuum/math.ts'
import { projectRock } from '../src/games/hardVacuum/rockProjection.ts'

const near = (actual, expected) => assert.ok(Math.abs(actual-expected) < 1e-8, `${actual} ≠ ${expected}`)

test('the receiving bay spins up only when a borrowed cell seats and stays live after loading', () => {
  const state = freshExpedition(), rt = freshRuntime()
  const socket = SOCKETS.find(s => s.id === 'works-power')
  const ship = { pos:{ x:socket.pos.x, y:socket.pos.y+120 }, vel:{x:0,y:0}, radius:15, angle:0 }
  const rocks = [{kind:'blue', sourceId:'foundry', radius:20, pos:{...socket.pos}, vel:{x:0,y:0}, rot:[0,0,0]}]
  rt.elapsed = 972
  const step = () => stepExpedition(state, rt, {dt:SIMULATION_STEP, ship, rocks, harpoon:{state:'idle'}, beam:{active:false}})
  step()
  assert.equal(motorDrive(state,rt,socket.id).light,0)
  for (let i=0; i<60 && rocks.length; i++) step()
  assert.equal(rocks.length,0)
  assert.deepEqual(motorDrive(state,rt,socket.id),{travel:0,light:0})
  rt.elapsed += .25
  assert.equal(motorDrive(state,rt,socket.id).light,.5)
  assert.equal(motorDrive(state,rt,socket.id,.7).light,0)
  assert.equal(motorDrive(state,rt,'foundry').light,0)
  rt.elapsed += 1.35
  near(motorDrive(state,rt,socket.id).travel,.8)
  rt.elapsed += 1
  near(motorDrive(state,rt,socket.id).travel,1.8)
  const restored = parseExpedition(JSON.stringify(state))
  assert.equal(restored.motorStarts,undefined)
  assert.equal(motorDrive(restored,freshRuntime(),socket.id).light,1)
})

for (const hz of [30,50,60,75,90,120,144]) test(`${hz} Hz presentation keeps the ship, cargo and rolling rocks together at 60 physics steps`, () => {
  const motion = new FlightMotion(), clock = new SimulationClock()
  const ship = {pos:{x:0,y:0}, angle:0}, rock = {pos:{x:22,y:0}, rot:[0,0,0]}, cargo = {pos:{x:-44,y:0}}
  let steps = 0
  for (let i=0; i<=hz; i++) {
    const time = i*1000/hz
    clock.advance(time,true,() => {
      motion.beforeStep(ship,[rock],{cargo})
      ship.pos.x++; rock.pos.x++; cargo.pos.x++; rock.rot[1]+=.01; steps++
    })
    const pose = motion.ship(ship,clock.substepSeconds)
    near(pose.pos.x,Math.max(0, i*60/hz - 1))
    near(motion.position(rock).x,pose.pos.x+22)
    near(motion.position(cargo).x,pose.pos.x-44)
    near(motion.rotation(rock)[1],pose.pos.x*.01)
    near(ship.pos.x,steps)
  }
  assert.equal(steps,60)
  motion.reset()
  assert.equal(motion.position(rock),rock.pos)
  clock.reset()
  assert.equal(clock.substepSeconds,0)
})

test('fractional 60 Hz timestamps and missed frames never double-step or stall a coasting camera', () => {
  const motion = new FlightMotion(), clock = new SimulationClock()
  const ship = { pos: { x: 0, y: 0 }, angle: 0 }, haven = { ...ship.pos }, bot = { pos: { x: 32, y: 0 } }
  for (let i = 0; i < 150; i++) {
    if (i === 80) continue
    const time = Math.round(i*10000/60)/10 + (i === 17 ? -4 : 0)
    clock.advance(time,true,() => {
      motion.beforeStep(ship,[],{},haven,[bot])
      ship.pos.x += 2
      haven.x += 2
      bot.pos.x += 2
    })
    const pose = motion.ship(ship,clock.substepSeconds)
    near(pose.pos.x,Math.max(0,time*.12 - 2))
    near(motion.havenPosition(haven).x,pose.pos.x)
    near(motion.position(bot).x,pose.pos.x+32)
  }
})

test('presentation crosses the angle seam by the short arc and snaps to new bodies or warps', () => {
  const motion = new FlightMotion(), ship = {pos:{x:3,y:4},angle:Math.PI-.1}
  motion.beforeStep(ship,[],{})
  ship.angle = -Math.PI+.1
  near(motion.ship(ship,SIMULATION_STEP/2).angle,Math.PI)
  ship.pos.x += 600
  assert.equal(motion.ship(ship,0),ship)
  const other = {...ship}
  assert.equal(motion.ship(other,0),other)
})

test('cached asteroid facets match projected geometry, winding and edge adjacency through a tumble', () => {
  const mesh = makeRockMesh(26,713), original = structuredClone(mesh)
  const initial = projectRock(mesh,[0,0,0])
  assert.equal(initial.edges.length,30)
  for (const e of initial.edges) assert.ok(e.faces.length === 2 && e.faces.every(f => f.idxs.includes(e.a) && f.idxs.includes(e.b)))
  for (const angles of [[.42,.09,.68], [0,0,0], [-1.4,2.2,8.7]]) {
    const projection = projectRock(mesh,angles)
    assert.equal(projection,initial)
    const points = mesh.verts.map(p=>rotZ(rotY(rotX(p,angles[0]),angles[1]),angles[2]))
    points.forEach(([x,y,z],i)=>{
      near(projection.points[i].x,x*260/(260+z))
      near(projection.points[i].y,y*260/(260+z))
    })
    for (const face of projection.faces) {
      const [a,b,c] = face.idxs.map(i=>points[i])
      const n = normalize3(cross3(b.map((x,i)=>x-a[i]),c.map((x,i)=>x-a[i])))
      const direction = Math.sign(n.reduce((sum,x,i)=>sum+x*a[i],0))
      assert.equal(face.isFront,n[2]*direction < -1e-4)
      assert.equal(face.isBack,n[2]*direction > 1e-4)
      near(face.z,(a[2]+b[2]+c[2])/3)
    }
  }
  assert.deepEqual(mesh,original)
})

test('wall clearance follows the body across changing radii, doors and station boundaries',()=>{
  const polygon=(radius)=>Array.from({length:32},(_,i)=>({
    x:radius*Math.cos(i*Math.PI/16),y:radius*Math.sin(i*Math.PI/16),
  }))
  const gate=x=>[{x,y:-40},{x:x+10,y:-40},{x:x+10,y:40},{x,y:40}]
  const hall={boundary:polygon(180),obstacles:[gate(90)]}
  const closed={...hall,obstacles:[gate(14)]}
  const smaller={...hall,boundary:polygon(70)}
  const pos={x:0,y:0}, vel={x:0,y:0}
  function check(map,x,y,radius){
    Object.assign(pos,{x,y})
    Object.assign(vel,{x:8,y:-6})
    // Fresh identity forces a full check even if the last centre was clear.
    const expectedPos={...pos}, expectedVel={...vel}
    const expected=resolveCircleInCavern(expectedPos,expectedVel,radius,.55,map)
    const actual=resolveCircleInCavern(pos,vel,radius,.55,map)
    assert.deepEqual({actual,pos,vel},{actual:expected,pos:expectedPos,vel:expectedVel})
    return actual.collided
  }
  assert.equal(check(hall,0,0,10),false)
  assert.equal(check(closed,6,0,10),true)
  assert.equal(check(hall,60,0,10),false)
  assert.equal(check(hall,60,0,32),true)
  assert.equal(check(hall,-65,0,10),false)
  assert.equal(check(smaller,-65,0,10),true)
  for(let i=0;i<800;i++){
    check(i%61<30?hall:closed,185*Math.sin(i*.023),66*Math.sin(i*.044),8+i%7)
  }
})
