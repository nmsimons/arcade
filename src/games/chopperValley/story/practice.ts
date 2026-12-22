import { admit, checkIn, entrance } from '../admission.ts'
import { startConversation } from '../conversation.ts'
import { settle } from '../daybook.ts'
import { bedsideActivity, heading, stageWork } from '../dailyLife.ts'
import { deckHeight } from '../valley.ts'
import type { Period } from './schema.ts'
import { locate } from '../errands.ts'
import { stand } from '../footwork.ts'
import { jobSites, order, selectJob, waitHere } from '../jobs.ts'
import { cottageRooms } from '../lakeBuildings.ts'
import { clearSolids } from '../pilotClearance.ts'
import { nearbyPerson } from '../staff.ts'
import { footing } from '../traversal.ts'
import type { WorkingFlight } from '../workingDay.ts'
import { story } from './book.ts'
import { stanley } from '../stanley.ts'
import type { StoryState } from './runtime.ts'

type Person = WorkingFlight['staff'][number]

export function visitAngle(f:WorkingFlight,bearing:number) {
  if(f.rooms?.cut)return bearing+1.06
  // A sideways view separates the two silhouettes. Prefer the side
  // that leaves the shop front or the lookout cabin behind them.
  for(const delta of [-1.06,1.06,-.68,.68]){
    const view=bearing+delta
    const {x,y,z}=f.pilot
    let clear=true
    for(let d=.75;d<6;d+=.5){
      if(deckHeight(x+Math.sin(view)*d,y+Math.cos(view)*d,.27,true)>z+1.1+d*.53){
        clear=false
        break
      }
    }
    if(clear)return view
  }
  return bearing-1.06
}

export function visitCaption(f:WorkingFlight,id:string){
  const actor=f.staff.find(a=>a.profile.id===id)
  const j=actor?.trip
  if(!actor||!j)return
  return actor.profile.name+' · '+(j.wait?j.action:heading(j)??'On the way')
}

function inTheWay(actor:Person,x:number,y:number,clearance:number) {
  const trip=actor.trip
  if(!trip)return false
  for(let i=trip.next;i<Math.min(trip.next+8,trip.path.length);i++){
    const a=trip.path[i-1], b=trip.path[i]
    const dx=b.x-a.x,dy=b.y-a.y
    const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy||1)))
    if((x-a.x-dx*t)**2+(y-a.y-dy*t)**2<clearance**2)return true
    if(b.wait)break
  }
  return false
}

// Rehearse only in an isolated dev session. Put the pilot on the
// speaker's actual floor, within earshot and clear of furniture.
function visit(f: WorkingFlight, actor: Person, speak=true, clearance=speak?0:1.14):boolean {
  const p = f.pilot
  const level = actor.trip?.level ?? 0
  for (const radius of [1.5, 1.26, 1.72, 1.05, 2.04, .91, 2.32, .77]) {
    for (let i = 0; i < 32; i++) {
      const angle = actor.yaw + (speak ? 0 : Math.PI*.7) + ((i % 2 ? -1 : 1) * Math.ceil(i / 2) * Math.PI) / 16
      const x = actor.x + radius * Math.cos(angle),
        y = actor.y + radius * Math.sin(angle)
      if(clearance && inTheWay(actor,x,y,clearance))continue
      Object.assign(p, { x, y, z: actor.z, yaw: angle - Math.PI })
      f.rooms = cottageRooms()
      f.rooms.resume?.(f, level)
      const floor = footing(f, x, y, actor.z)
      if (floor === undefined || nearbyPerson(f) !== actor) continue
      if (
        !f.rooms.cut &&
        [0, 1, 2, 3].some(
          (i) =>
            footing(f, x + 0.34 * Math.cos((i * Math.PI) / 2), y + 0.34 * Math.sin((i * Math.PI) / 2), floor) ===
            undefined,
        )
      )
        continue
      p.z = floor
      clearSolids(f, floor)
      if (p.x !== x || p.y !== y) continue
      stand(p)
      if (!speak || startConversation(f)) return true
    }
  }
  // A small kitchen sometimes has no full metre of spare aisle.
  // Prefer room to pass on foot before taking the last open spot.
  return !!clearance && visit(f,actor,speak,clearance>1?.79:0)
}

function treatment(f: WorkingFlight, actor: Person, id: string) {
  const job = f.day.jobs.find((j) => j.id === id)!
  const r = job.rescue!
  if (!actor.injury) {
    Object.assign(actor, { x: checkIn.x - 1.35, y: checkIn.y - .63, z: 0 })
    admit(f, r, actor, story.missions[id].arrival)
  } else {
    Object.assign(actor, entrance, { trip: undefined })
    admit(f, r, actor, story.missions[id].arrival)
    const trip = actor.trip!
    const bed = trip.path.at(-1)!
    Object.assign(trip, {
      next: trip.path.length,
      action: bed.action,
      motion: bed.motion,
      wait: Infinity,
      duration: Infinity,
      elapsed: 3,
    })
    Object.assign(actor, { x: bed.x, y: bed.y, z: bed.z, yaw: bed.face })
    locate(trip, actor.x, actor.y)
    r.stage = 'treated'
  }
  stand(actor)
}

// Start beside the chosen person in the isolated practice slot.
// A later period assumes the pilot has finished the earlier trips.
// Doors, conversations, foot traffic and controls are the normal game.
export function rehearseVisit(f:WorkingFlight,id:string,part:Period){
  f.time=3
  const person=f.staff.find(a=>a.profile.id===id)
  if(!person)return false
  if(part!=='morning'){
    f.dog=stanley(true)
    for(const [i,job] of f.day.jobs.entries()){
      const info=order(job)
      if(info.kind==='sling' && f.stagedCargo){
        f.cargo=f.stagedCargo
        f.stagedCargo=null
        Object.assign(f.cargo,f.cargo.to,{delivered:true})
      }
      if(info.kind==='passenger'){
        const guest=f.staff.find(a=>a.profile.id===info.client)!
        if(info.call){
          job.offer='radio'
          selectJob(f,i)
          treatment(f,guest,job.id)
          if(guest.injury)guest.trip!.elapsed=30
        }else{
          const stop=jobSites().find(s=>s.name===info.to)!
          waitHere(guest,{...stop,x:stop.x+4.1},Math.PI,info.arrival,info.arrivalPose!=='read')
        }
      }
      delete job.offer
      job.paid=true
    }
    f.day.selected=-1
    if(part==='evening') {
      f.day.finished=f.time
      f.day.dusk=f.time-26
    }
    for(const actor of f.staff) {
      if(actor.trip?.motion==='cot')bedsideActivity(f,actor,part)
      else stageWork(f,actor,part)
    }
  }
  return visit(f,person,false)
}

export function rehearseConversation(f: WorkingFlight, key: string, state: StoryState) {
  f.time = 3
  f.memories = state.memories
  const speaker = story.scenes[key].person
  for (const { id, phase, started, transport, whistle } of state.jobs) {
    const job = f.day.jobs.find((j) => j.id === id)!
    if (job.offer) {
      job.offer = 'board'
      selectJob(f, f.day.jobs.indexOf(job))
    }
    job.transport = transport
    if (job.rescue) job.rescue.answered = whistle
    const info = order(job)
    if (info.kind === 'passenger') {
      job.aboard = !!started
      if (info.sights)
        job.visits = phase === 'sight' ? 1 : phase === 'toured' || phase === 'paid' ? info.sights.length : 0
      if (phase === 'found' && job.rescue) job.rescue.stage = 'pickup'
      // A sight is viewed before the final landing. Putting a returning
      // tourist at the pickup point would immediately settle a round trip.
      if (phase === 'paid' || job.visits) {
        const guest = f.staff.find((a) => a.profile.id === info.client)!
        const there = phase === 'paid' ? info.to : info.sights![job.visits - 1]
        const stop = jobSites().find((s) => s.name === there)!
        if (job.rescue) treatment(f, guest, id)
        else {
          // A new radio passenger may be waiting 7.5 m from the same
          // landing site. Keep arrivals at the normal cabin exit instead.
          waitHere(
            guest,
            { ...stop, x: stop.x + (phase === 'paid' ? 4.08 : 7.5) },
            Math.PI,
            phase === 'paid' ? info.arrival : info.plan,
            phase === 'paid' ? info.arrivalPose !== 'read' : info.waitingPose === 'watch',
          )
        }
      }
    } else if (info.kind === 'freight' && (phase === 'collected' || phase === 'paid')) {
      f.kit.shelf = 0
      if (phase === 'collected') f.kit.place = transport === 'truck' ? 'truck' : 'aboard'
      else f.kit.delivered = true
    } else if (info.kind === 'sling' && phase === 'paid' && f.cargo) {
      Object.assign(f.cargo, f.cargo.to, { delivered: true })
    }
    if (phase === 'paid') settle(f.day, job, info.fare, f.time, info.title)
  }
  if (state.period === 'evening') f.day.dusk = f.time - 26
  const person = f.staff.find((a) => a.profile.id === speaker)!
  if (state.period && state.period!=='morning' && !person.injury) stageWork(f,person,state.period)
  return visit(f, person) && f.conversation?.scene === key
}
