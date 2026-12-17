import assert from 'node:assert/strict'
import test from 'node:test'
import { expeditionMap, freshExpedition, freshRuntime, powerReceiver, SOCKETS } from '../src/games/hardVacuum/expedition.ts'
import { flightTelemetry } from '../src/games/hardVacuum/flightTelemetry.ts'
import { DOCK_SPEED, DOCK_RADIUS } from '../src/games/hardVacuum/expeditionPhysics.ts'
import { laserCapacityMs } from '../src/games/hardVacuum/upgrades.ts'
import { RECOVERY_SEAL, RECOVERY_SPEED } from '../src/games/hardVacuum/havenRecovery.ts'
import { surveyContacts } from '../src/games/hardVacuum/surveyContacts.ts'
import { recordSurvey } from '../src/games/hardVacuum/survey.ts'

function fixture() {
  const state = freshExpedition(), rt = freshRuntime()
  const ship = { angle:Math.PI, pos: {...state.campaign.haven}, vel: {x:0, y:0} }
  const laser = {energyMs:laserCapacityMs(state)/2, cooldownMs:0}
  const read = (hook = {state:'idle'}) => flightTelemetry(state, rt, ship, hook, laser)
  return {state, rt, ship, laser, read}
}

test('drift marker follows actual motion independently of heading and disappears at rest', () => {
  const {ship,read} = fixture()
  assert.equal(read().heading,180)
  assert.equal(read().course,undefined)
  ship.vel.x=18
  assert.equal(read().course,0)
  ship.angle=Math.PI/2
  assert.equal(read().heading,90)
  assert.equal(read().course,0)
  ship.vel={x:0,y:-5}
  assert.equal(read().course,-90)
  ship.vel.y=-.49
  assert.equal(read().course,undefined)
})

test('docking instruments respect the stowed connector and exact flight limits', () => {
  const {state,rt,ship,laser,read} = fixture()
  ship.vel.y = 0.01
  assert.equal(read().speed,0)
  state.campaign.havenLinkPending = true
  assert.equal(read().dock, undefined)
  delete state.campaign.havenLinkPending
  rt.havenLinkRetraction = 0.5
  assert.equal(read().dock, undefined)
  delete rt.havenLinkRetraction
  ship.pos.x += DOCK_RADIUS
  ship.vel.y = -DOCK_SPEED
  assert.equal(read().dock,'ready')
  assert.equal(read().fast,false)
  ship.vel.x = 0.1
  assert.equal(read().dock,'speed')
  assert.equal(read().fast,true)
  assert.equal(read().speed,DOCK_SPEED+1)
  ship.pos.x += .01
  assert.equal(read().dock,'position')
  assert.equal(read().laser,50)
  laser.energyMs = 0
  laser.cooldownMs = 300
  assert.equal(read().cooling,true)
})

test('a live tow uses load velocity and transitions to custody only after shutter seal', () => {
  const {state,rt,read} = fixture()
  const rock = {pos:{...state.campaign.haven}, vel:{x:0,y:RECOVERY_SPEED+1}, cargoId:'impact'}
  const hook = {state:'attached',rock}
  assert.equal(read(hook).load.fast,true)
  rock.vel.y--
  assert.equal(read(hook).load.fast,false)
  assert.equal(read().load,undefined)
  assert.equal(read({state:'deployed'}).load.name,'No contact')
  assert.equal(read({state:'reeling'}).load,undefined)
  assert.equal(read({state:'attached',rock:{terminalId:'contract'}}).load,undefined)
  assert.equal(read({state:'attached',rock:{sourceId:'breach-power',kind:'blue',pos:rock.pos,vel:rock.vel}}).load.name,'Power cell')
  rt.recovery = {id:'impact',time:RECOVERY_SEAL-.01,secured:false}
  assert.equal(read().load.phase,'Sealing')
  assert.ok(read().load.progress<1)
  rt.recovery.secured=true
  rt.recovery.time=RECOVERY_SEAL+.2
  assert.equal(read().load.phase,'Secured')
  assert.equal(read().load.progress,1)
  delete rt.recovery
  assert.equal(read().load,undefined)
})

test('the survey key cannot reveal unknown cargo, replay a log or leave a marker at the spawn', () => {
  const state=freshExpedition()
  state.surveyed=[]
  const contacts=()=>surveyContacts(state)
  assert.deepEqual(contacts().map(c=>c.kind),['Haven'])
  recordSurvey(state.surveyed,{x:7110,y:3600},expeditionMap(state))
  assert.ok(contacts().some(c=>c.kind==='Module'))
  assert.ok(contacts().some(c=>c.kind==='Log'))
  assert.ok(!contacts().some(c=>c.kind==='Pod'))
  state.campaign.records=['contract', 'first-light']
  state.cargo={impact:{pos:{x:7900,y:3560}}}
  assert.ok(!contacts().some(c=>c.kind==='Module'))
  recordSurvey(state.surveyed,{x:8050,y:3560},expeditionMap(state))
  assert.deepEqual(contacts().find(c=>c.kind==='Module').pos,state.cargo.impact.pos)
  assert.ok(!contacts().some(c=>c.kind==='Log' && c.pos.x===8280))
  state.impactShieldInstalled=true
  assert.ok(!contacts().some(c=>c.kind==='Module'))
})

test('the survey retires the used cell and powered socket independently', () => {
  const state=freshExpedition(), [a,b]=SOCKETS
  powerReceiver(state,a.id,b.id)
  const contacts=surveyContacts(state,true)
  const has=(kind,pos)=>contacts.some(c=>c.kind===kind && c.pos.x===pos.x && c.pos.y===pos.y)
  assert.ok(has('Cell',a.source))
  assert.ok(!has('Cell',b.source))
  assert.ok(!has('Socket',a.pos))
  assert.ok(has('Socket',b.pos))
})
