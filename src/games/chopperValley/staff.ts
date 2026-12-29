import { local, worldPoint } from './buildings/axes.ts'
import { zebra, usingZebra } from './townPaving.ts'
import type { Flight } from './flight.ts'
import { footwork, stand, balance, stride, jogSpeed, runSpeed } from './footwork.ts'
import { injuryLabel, paceLimit } from './injury.ts'
import { examinePatient, examining } from './admission.ts'
import { moorings } from './lake.ts'
import { skiff } from './valley.ts'
import { occupant } from './visitors.ts'
import { directory, people, profileFor, routine } from './residents.ts'
import { walkAt } from './buildings/walking.ts'
import { begin, locate, journeyFloor, journeyTread, localPoint, pause, type Journey } from './errands.ts'
import { climbWatch } from './watchChange.ts'
import { climbRock } from './climbingTrip.ts'
import { dailyPeriod } from './daybook.ts'
import { sittingTime, takeSeat } from './chairs.ts'
import { callStanley, updateDog } from './stanley.ts'
import { awaitingWork, continueDay, expectedAtCounter, finishOnFoot, fuelErrand, leaveForPickup, meeting, pendingCall, reportForDuty, takeWalk, walkBetween } from './dailyLife.ts'
import { riverside } from './district.ts'
import { apronX, safetyLine } from './lumber.ts'
import { inMill, millClosed, millFor } from './millStation.ts'
import { driveLeg } from './serviceRoad.ts'
import { stillAtPump } from './fuelStop.ts'
import { goAround, landingLane, passWalker, stepClear, walkingPace } from './footTraffic.ts'
import { insideTruck } from './pickup.ts'

export type { Outfit } from './residents.ts'

// Check both directions at the kerb. A driver already inside braking
// distance goes through before the pedestrian claims the crossing.
function canCross(f: Flight) {
  for (const car of [...f.traffic,...f.parking.moved]) {
    if (Math.abs(car.y - zebra.y) > 4.5) continue
    const dx = zebra.x - car.x,
      end = car.length / 2 + zebra.halfWidth + 0.55
    if (Math.abs(dx) < end || (dx * car.c > 0 && Math.abs(dx) < end + car.speed ** 2 / 4.4 + 1.6))
      return false
  }
  const d = f.truck
  if (Math.abs(d.y - zebra.y) > 5.7) return true
  const dx = zebra.x - d.x
  return Math.abs(dx) > 4 && (dx * d.c * d.speed <= 0 || Math.abs(dx) > 5 + d.speed ** 2 / 10)
}

// The same person moves from the room to the street and onto a ride.
// Only the immutable route is shared between runs.
export function createStaff(date = 0) {
  return people.map(({ id }) => staffMember(profileFor(occupant(id, date))))
}

export function staffMember(profile: ReturnType<typeof profileFor>, path = routine(profile)) {
  const index = directory.indexOf(profile)
  const trip = begin(path)
  const {x,y,z,face} = trip.path[0]
  const person = {
    ...footwork(), index, profile, trip: trip as Journey | undefined,
    outfit:profile.outfit, jacket:profile.jacket, x,y,z, yaw:face ?? 0,
    crossing:false, along:y-zebra.y, waiting:0, attention:0,
    floor:(u:number,v:number)=>journeyFloor(trip,u,v),
  }
  locate(trip,x,y)
  person.tread = (u,v)=>journeyTread(trip,u,v)
  stand(person)
  return person
}

export function staffAt(
  f: Flight,
  x: number,
  y: number,
  z: number,
  radius: number,
  ignore?: Flight['staff'][number],
) {
  const dog=f.dog
  if(dog && Math.abs(dog.z-z)<.75 && (dog.x-x)**2+(dog.y-y)**2 < (radius+.08)**2)return true
  return f.staff.some(
    (a) => a !== ignore && Math.abs(a.z - z) < 1.65 && (a.x - x) ** 2 + (a.y - y) ** 2 < radius ** 2,
  )
}

// Each vehicle follows its named driver or crew, even if a bump has
// pushed it out of its original space. The pilot has the orange SUV.
const keepers = new Map<string,string>()
for(const person of people) {
  for(const id of [person.car,person.boat]) if(id){
    const shared = keepers.get(id)
    keepers.set(id,shared ? shared+' & '+person.name : person.name)
  }
}
const dinghies = [skiff,...moorings]
function parkedNear(f:Flight) {
  const p=f.pilot
  if(f.rooms?.cut || f.region) return
  let name, closest=1.64**2
  for(const car of f.parking.cars) {
    if(car.training || Math.abs(car.z-p.z)>1)continue
    const dx=p.x-car.x,dy=p.y-car.y
    const along=Math.max(0,Math.abs(dx*car.c+dy*car.s)-car.length/2)
    const side=Math.max(0,Math.abs(dy*car.c-dx*car.s)-car.width)
    const dist=along*along+side*side
    if(dist<closest) {
      name=car
      closest=dist
    }
  }
  for(const boat of dinghies) {
    if(Math.abs(boat.h-p.z)>1) continue
    const dist=Math.max(0,Math.abs(boat.x-p.x)-boat.w)**2 + Math.max(0,Math.abs(boat.y-p.y)-boat.d)**2
    if(dist<closest) {
      name=boat
      closest=dist
    }
  }
  if (name && (name.id === 'campers' || name.id === 'guest') && f.day?.shift) {
    const date = f.day.morning.number
    const names = people.filter(p => p.car === name.id).map(p => profileFor(occupant(p.id, date)).name)
    return name.name + ' · ' + names.join(' & ')
  }
  const keeper=name && keepers.get(name.id)
  if(name && keeper) return name.name+' · '+keeper
}

// The hint and the action must agree, even through a cutaway wall.
// Keep the same partner as the pilot turns or another person walks by.
export function nearbyPerson(f: Flight, speaker?: string) {
  const p = f.pilot
  if (p.mode !== 'walking' || p.travel.mode !== 'ground' || (!speaker && p.speed > 2.7)) return
  let best = (speaker ? 3.1 : 2.62) ** 2
  let closest
  let examiner
  for (const person of f.staff) {
    if (speaker && person.profile.id !== speaker) continue
    if (person.trip?.climbing !== undefined || person.trip?.driving) continue
    if (Math.abs(person.z-p.z) > 0.74) continue
    const dist = (p.x-person.x)**2+(p.y-person.y)**2
    if (dist > best) continue
    const lot = person.trip?.inside
    if (lot !== f.rooms?.cut?.lot) continue
    if (lot) {
      if (person.trip!.level !== f.rooms!.level) continue
      if (!walkAt(lot)(f.rooms!.level).across(
        local(lot,p.x,p.y),
        local(lot,person.x,person.y),
      )) continue
    }
    // Sal stands between the aisle and the cot during an exam. Keep
    // the patient in reach while reserving Sal's own time for the exam.
    if (!speaker && examining(person.trip?.motion)) {
      examiner = person
      continue
    }
    closest = person
    best = dist
  }
  return closest ?? examiner
}

// Discovery belongs in the existing on-foot hint, never a floating name tag.
export function neighbour(f: Flight, closest: ReturnType<typeof nearbyPerson> | null = nearbyPerson(f)) {
  const p = f.pilot
  if (p.mode !== 'walking' || p.travel.mode !== 'ground' || p.speed > 2.7) return
  if (!closest) return parkedNear(f)
  const {profile,trip,injury} = closest
  if (injury && trip?.motion !== 'cot') return profile.name + ' · ' + injuryLabel(injury)
  return profile.name + ' · ' + (trip?.wait && trip.action || profile.job)
}

// Reserve the truck's actual travel lane. Give a passing vehicle a
// moment to clear before choosing to turn back at an obstruction.
function clear(f: Flight, a: Flight['staff'][number], x: number, y: number) {
  // Two walkers can be backing out of the same aisle for the carrier.
  // Give each space to retreat, including along a temporary detour.
  const trip = a.trip
  const yielding = f.carry && trip?.inside && trip.inside === f.rooms?.cut?.lot
  if (yielding) {
    for (const other of f.staff) {
      if (other === a || other.trip?.inside !== trip.inside || other.trip?.level !== trip.level) continue
      const gap = (other.x - x) ** 2 + (other.y - y) ** 2
      if (gap < .6 ** 2 && gap <= (other.x - a.x) ** 2 + (other.y - a.y) ** 2) return false
    }
  }
  const z = a.z
  const load=f.cargo??f.stagedCargo
  if(load && Math.abs(z-load.z)<1.75 && Math.abs(load.x-x)<1.55 && Math.abs(load.y-y)<1.15)return false
  if (f.parking?.mask)
    for (const car of f.parking.moved) {
      if (Math.abs(z - car.z) > 1.7) continue
      const dx = x - car.x,
        dy = y - car.y
      if (
        Math.abs(dx * car.c + dy * car.s) < car.length / 2 + 0.46 &&
        Math.abs(dy * car.c - dx * car.s) < car.width + 0.46
      )
        return false
    }
  const d = f.truck,
    p = f.pilot
  // The short bends into and out of the handoff need the same clearance
  // as the final step to the handles, even when the pilot stays put.
  const handoff = a.profile.id === 'ken' && typeof f.day?.hydroDeparture === 'number' &&
    Math.hypot(x - f.kit.x, y - f.kit.y) < 1.3
  if (p.mode !== 'seated' && p.mode !== 'driving' && Math.abs(z - p.z) < 1.7) {
    // Look to the closest point on the pilot's next stride, including
    // the landing run of a jump. Leave the pilot a clear line through.
    const dx = x - p.x,
      dy = y - p.y
    const t = Math.max(0, Math.min(0.9, (dx * p.vx + dy * p.vy) / Math.max(0.01, p.speed ** 2)))
    const ahead = (dx - t * p.vx) ** 2 + (dy - t * p.vy) ** 2
    const here = (a.x - p.x - t * p.vx) ** 2 + (a.y - p.y - t * p.vy) ** 2
    const radius = yielding ? 1.44 : f.carry ? 1.2 : trip?.inside || handoff ? .7 : .95
    if (ahead < radius ** 2 && ahead <= here) return false
  }
  const u = x - d.x,
    v = y - d.y
  if (Math.abs(z - d.z) < 1.7 && Math.abs(u * d.s - v * d.c) < 1.67) {
    const along = u * d.c + v * d.s
    if (Math.abs(along) < 2.94 || (along * d.speed > 0 && Math.abs(along) < 2.94 + Math.abs(d.speed) * 0.72)) {
      // The passenger step is inside the normal passing distance.
      // Let someone already there walk out alongside a parked pickup.
      if (Math.abs(d.speed) >= .24 || insideTruck(d, x, y, .336)) return false
      const dx = a.x - d.x, dy = a.y - d.y
      const here = Math.min(2.94 - Math.abs(dx * d.c + dy * d.s), 1.67 - Math.abs(dx * d.s - dy * d.c))
      const next = Math.min(2.94 - Math.abs(along), 1.67 - Math.abs(u * d.s - v * d.c))
      if (!handoff && next > here + 1e-6) return false
    }
  }
  if (!trip?.aside && f.z - z < 2.3 && landingLane(f, x, y)) {
    // Let someone already alongside a parked aircraft step out of
    // the outer buffer. Never lead them through the skid clearance.
    if (!f.grounded || landingLane(f, x, y, true) || !landingLane(f, a.x, a.y)) return false
    const across = (u: number, v: number) => Math.abs((v - f.y) * Math.cos(f.yaw) - (u - f.x) * Math.sin(f.yaw))
    if (across(x, y) < across(a.x, a.y)) return false
  }
  return true
}

// In a doorway a courteous stop can become a deadlock. Look for a
// route around the pilot. In a one-person opening, step off the line
// of the door and let them pass before resuming the same errand.
function makeRoom(f: Flight, a: Flight['staff'][number], trip: Journey) {
  const lot=trip.inside, p=f.pilot, target=trip.path[trip.next]
  if (!lot || !target || trip.stairs!==undefined || f.rooms?.cut?.lot!==lot ||
    f.rooms.level!==trip.level || Math.hypot(a.x-p.x,a.y-p.y)>(f.carry ? 3 : 2.25)) return
  const nav=walkAt(lot)(trip.level)
  const here=local(lot,a.x,a.y), there=local(lot,target.x,target.y)
  const pilot=local(lot,p.x,p.y)
  if (f.carry) {
    // Leave room for both the patient's span and the turn through
    // the door. If the aisle is too narrow, back up to the next bay.
    const c = Math.cos(p.yaw - lot.turn), s = Math.sin(p.yaw - lot.turn)
    const dx = here.x - pilot.x, dy = here.y - pilot.y
    const side = dy * c - dx * s, ahead = dx * c + dy * s
    if ((Math.abs(side) > 1.05 || ahead < -.5) && Math.hypot(dx, dy) > 1.48) return
    const dir = side > 0 ? 1 : -1
    for (const length of [0, .48, .96, 1.44, 1.92, 2.4]) {
      for (const width of [1.6, 1.18, 1.08]) for (const edge of [dir, -dir]) {
        const across = width * edge - side
        const spot = { x: here.x + c * length - s * across, y: here.y + s * length + c * across }
        if (Math.hypot(spot.x - pilot.x, spot.y - pilot.y) < 1.58 || !nav.clear(spot)) continue
        const goal = worldPoint(lot, spot.x, spot.y)
        const close = (q: { x: number; y: number }) => Math.hypot(goal.x - q.x, goal.y - q.y) < .72
        if (f.staff.some(b => b !== a && b.trip?.inside === lot && b.trip.level === trip.level &&
          (close(b) || b.trip.passing?.some(close)))) continue
        const path = nav.route(here, spot, .15)
        if (!path.length || path.some(q => (q.x - pilot.x) * c + (q.y - pilot.y) * s < 0)) continue
        // The floor grid knows the walls. Test the first stride
        // against the people in the aisle before committing to it.
        const first = worldPoint(lot, path[0].x, path[0].y)
        const u = first.x - a.x, v = first.y - a.y
        const stride = Math.min(1, .35 / Math.max(.01, Math.hypot(u, v)))
        if (!clear(f, a, a.x + u * stride, a.y + v * stride)) continue
        const next = nav.route(spot, there, .15)
        if (!next.length) continue
        trip.passing = [...path, ...next.slice(0, -1)].map(q => worldPoint(lot, q.x, q.y))
        return
      }
    }
    return
  }
  // The furthest point of a 20 cm grid cell is 14 cm from its centre.
  // A smaller search leaves a patient stuck behind the pilot in Treatment.
  const via=nav.route(here,there,.15,pilot)
  if(via.length>1) {
    trip.passing=via.slice(0,-1).map(q=>worldPoint(lot,q.x,q.y))
    return
  }
  const toward=Math.atan2(there.y-here.y,there.x-here.x)
  for(const side of [1,-1]) for (const back of [0,.63,1.06]) {
    const c=Math.cos(toward), s=Math.sin(toward)
    const spot={x:here.x-s*side-c*back,y:here.y+c*side-s*back}
    if(!nav.clear(spot) || !nav.direct(here,spot) || Math.hypot(spot.x-pilot.x,spot.y-pilot.y)<1.1 ||
      !nav.direct(spot,there))continue
    trip.passing=[worldPoint(lot,spot.x,spot.y)]
    return
  }
}

// Look one stride down the walk. The feet still follow the checked
// segments, including very short ones around the inside of a bend.
function leadTurn(trip: Journey, x: number, y: number, remaining: number, speed: number) {
  let ahead = Math.min(.8, speed * .5) - remaining
  if (ahead <= 0 || !remaining) return 0
  let u = x, v = y
  for (let i = trip.next; ahead > 0 && i + 1 < trip.path.length; i++) {
    const p = trip.path[i], q = trip.path[i + 1]
    if (p.wait || p.action || p.cab || p.climb || p.stairs !== undefined) break
    const dx = q.x - p.x, dy = q.y - p.y, length = Math.hypot(dx, dy)
    if (!length) break
    const t = Math.min(1, ahead / length)
    u += t * dx
    v += t * dy
    ahead -= length
  }
  return Math.max(-.65, Math.min(.65, Math.atan2(x*v - y*u, x*u + y*v)))
}

function follow(f: Flight, a: Flight['staff'][number], trip: Journey, dt: number) {
  const emergency = trip.path[trip.next - 1].interrupt
  if (emergency && f.day && !pendingCall(f.day, a, emergency)) {
    // All pre-incident stops share the same patch of ground. Keep
    // the current pose through the brief pause before signalling.
    trip.next = trip.path.length - 1
    trip.wait = 0.67
  }
  const { path, next } = trip
  trip.elapsed += dt
  const from = path[next-1]
  const dest = path[next] ?? from
  const atPump = from.nozzle || dest.nozzle
  if (atPump && trip.fuel && !trip.driving && !stillAtPump(f,trip.fuel)) return finishOnFoot(a,trip)
  const cab=next < path.length && from.cab && dest.cab===from.cab
  if (trip.climbing !== undefined || cab) {
    const facing = cab ? from.face ?? -Math.PI/2 : -Math.PI/2
    const angle=facing-a.yaw,turn=Math.atan2(Math.sin(angle),Math.cos(angle))
    a.vx=a.vy=a.speed=0
    if(!trip.driving && Math.abs(turn)>.03){
      a.yaw+=Math.max(-dt*5.6,Math.min(dt*5.6,turn))
      stride(a,dt)
      return
    }
    const result=cab?driveLeg(f,a,trip,dt):from.climb==='ladder'?climbWatch(a,trip,dt):climbRock(f,a,trip,dt)
    if(result==='walk')return finishOnFoot(a,trip)
    if(result){
      trip.next++
      trip.elapsed=0
      locate(trip,a.x,a.y)
      stand(a)
    }
    return
  }
  // A stationary worker never probes the next stride. Interrupt the
  // activity on approach, without advancing the errand or its wait.
  const low = !f.grounded && !f.crash && f.z - a.z < 6 && f.z - a.z > -.5
  if (low && !trip.circuit && !a.injury && !trip.inside && !from.chair && trip.motion !== 'cot' &&
      trip.motion !== 'camp' && trip.motion !== 'kneel' && trip.motion !== 'paw' &&
      landingLane(f, a.x, a.y) && (!trip.aside || landingLane(f, trip.aside.x, trip.aside.y))) {
    trip.aside = stepClear(f, a)
  }
  if (trip.aside && (!low || Math.hypot(f.x - a.x, f.y - a.y) > 9)) trip.aside = undefined
  const aside = trip.aside
  const company=from.meet && trip.wait>0 && meeting(f,a,trip,from)
  const deferred=from.after && trip.wait>0 && f.day && awaitingWork(f.day,trip,from)
  const calling=from.motion==='paw' && trip.wait>0 && !deferred && !company && callStanley(f,trip,from)
  const facing=from.chair?from.face:trip.facing??from.face
  if(from.chair && trip.wait && (trip.elapsed<sittingTime+dt || trip.wait<sittingTime))
    takeSeat(a,trip,from)
  if(!aside && next === path.length && !a.speed && !a.attention && trip.elapsed > 1.5 &&
      (facing === undefined || Math.cos(facing-a.yaw) > .99999)) return
  const via=aside ?? trip.passing?.[0]
  const goalPoint=via ?? dest
  const x = goalPoint.x - a.x, y = goalPoint.y - a.y
  const speed = a.speed, yaw = a.yaw
  const remaining = Math.hypot(x,y), dx = x / (remaining || 1), dy = y / (remaining || 1)
  const ahead = Math.min(remaining, 0.35 + speed * speed / 13)
  a.crossing = !!(from.crossing && dest.crossing)
  a.along = a.y - zebra.y
  const kerb = a.crossing && !usingZebra(a) && a.along * dy < 0 && Math.abs(a.along) < zebra.approach + ahead
  const resting = aside ? remaining < .01 : trip.wait > 0
  if (aside) {
    a.waiting = clear(f,a,a.x + ahead*dx,a.y + ahead*dy) ? 0 : .14
  } else if (resting) {
    const hold=from.untilCall && f.day && pendingCall(f.day,a,from.untilCall)
    if(from.untilCall && !hold)trip.wait=Math.min(trip.wait,.67)
    // A person waiting on the radio is stationary. Keep them out of the
    // short departure window that tells following walkers to queue up.
    if(hold)trip.wait=Math.max(2,trip.wait-dt)
    if(!hold && !calling && !company && !deferred && !(trip.wait<=(from.chair?sittingTime+dt:1) && expectedAtCounter(f,a,trip)))trip.wait=Math.max(0,trip.wait-dt)
  }
  else if ((kerb && !canCross(f)) || !clear(f,a,a.x + ahead*dx,a.y + ahead*dy)) a.waiting = 0.14
  else a.waiting = Math.max(0, a.waiting - dt)
  if (!aside && !kerb && a.waiting && !resting) {
    trip.stalled=(trip.stalled??0)+dt
    if(dest.cab && !atPump && remaining<2.85 && trip.elapsed>6)return finishOnFoot(a,trip)
    if (!atPump && trip.stalled > (trip.inside && f.carry ? .16 : .38)) {
      if(trip.inside)makeRoom(f,a,trip)
      else goAround(f,a,trip)
      trip.stalled=0
    }
  } else trip.stalled=0
  const lead = resting || via || a.waiting ? 0 : leadTurn(trip,x,y,remaining,speed)
  const goal = resting && aside ? Math.atan2(f.y - a.y, f.x - a.x) :
    resting && facing !== undefined ? facing : Math.atan2(y,x) + lead
  const turn = Math.atan2(Math.sin(goal-yaw), Math.cos(goal-yaw))
  const after = via ? trip.passing?.[1] ?? dest : path[next+1] ?? dest
  const u = after.x-goalPoint.x, v = after.y-goalPoint.y
  const length = Math.hypot(u,v)
  const bend = Math.max(0, 1-(dx*u+dy*v)/(length||1))
  // Keep up on a shared trail, with enough speed in reserve to catch
  // up after a hairpin. Keep the ordinary slowdown for the final steps.
  const outdoors = dest.pace === 'pilot' ?
    Math.min(runSpeed, Math.max(f.pilot.speed + .65, Math.hypot(f.pilot.x - a.x, f.pilot.y - a.y) > 8 ? jogSpeed : 2.8)) :
    dest.pace ?? 1.5
  const freePace = aside ? 2.45 : trip.period === 'mill' ? (trip.inside ? 1.85 : 2.78) :
    Math.min(paceLimit(a.injury), trip.stairs !== undefined ? 1.06 : trip.inside ? 1.3 : dest.wait ? 1.5 : outdoors)
  // Ease off with the body's lean, not at each sample of the curve.
  const slowdown = via ? 0 : Math.min(.18, .6 * Math.abs(a.corner))
  const pace = resting ? 0 : walkingPace(f,a,dx,dy,freePace * (1 - slowdown))
  const corner = !via && dest.wait ? 0 : pace * Math.max(0.3,1-bend*0.45)
  const target = resting || a.waiting || Math.abs(turn)>1.84 ? 0 : Math.min(pace,Math.sqrt(corner*corner+6*remaining))
  a.speed = Math.max(speed-dt*7,Math.min(speed+dt*4.2,target))
  const walk = resting ? 0 : Math.min(a.speed * dt,remaining)
  a.x += walk*dx
  a.y += walk*dy
  const steer = resting || via ? turn : turn * (1 - Math.exp(-dt * 10))
  a.yaw += Math.min(dt*5.6,Math.max(-dt*5.6,steer))
  a.vx = dx*a.speed
  a.vy = dy*a.speed
  if (!via && !atPump && !a.waiting && !resting && walk<remaining && trip.elapsed%.14<dt)
    passWalker(f,a,trip,dx,dy,remaining-walk)
  if (via && !aside && walk>=remaining) trip.passing?.shift()
  else if (!aside && !resting && next < path.length && walk >= remaining) {
    // Spend the rest of this step on the next chord. Always stop at
    // a task, kerb or change of walking surface for its own checks.
    const left = a.speed * dt - walk
    const onward = path[next+1]
    if (onward && left > 0 && left < length && bend < .5 && !a.waiting && !dest.wait && !dest.action &&
        !dest.crossing && !dest.cab && !dest.climb && dest.stairs === undefined &&
        dest.lot === onward.lot && dest.level === onward.level) {
      const x = dest.x + u * left / length, y = dest.y + v * left / length
      if (clear(f,a,x,y)) {
        a.x = x
        a.y = y
      }
    }
    trip.next++
    if (trip.circuit && trip.next === path.length && f.day?.dusk == null) trip.next = 1
    trip.elapsed=0
    trip.wait=trip.duration=trip.next === path.length ? Infinity : dest.wait ?? 0
    trip.action=dest.action ?? ''
    trip.motion=dest.motion
    trip.company=undefined
    trip.deferred=undefined
    trip.facing=undefined
  }
  locate(trip,a.x,a.y)
  a.z = a.floor(a.x,a.y)
  balance(a,speed,yaw,turn,dt)
  stride(a,dt)
}

// Leon walks to the apron when the order comes in. Keep his actual
// itinerary, footsteps and collision position in the room throughout.
function millShift(f: Flight, a: Flight['staff'][number], dt: number) {
  const trip = a.trip
  if (!trip || a.injury || trip.recall || trip.period === 'pickup' || trip.driving) return false
  const crane = millFor(f)
  const mill = riverside.sawmill
  const requested = !millClosed(f) && (crane?.operating || f.day?.shift?.orders.active === 'rack' || (!f.day && inMill(f)))
  if (!requested) {
    // The season schedule takes over below. In free flight reconnect
    // the sawyer to the start of his usual round once the pilot leaves.
    if (!f.day && trip.period === 'mill' && trip.wait) {
      const round = routine(a.profile)
      const path = walkBetween([trip.path[trip.next - 1], round[0]])
      takeWalk(a, [...path, ...round.slice(1)], 'morning')
    }
    return false
  }
  if (trip.period !== 'mill') {
    if (f.day?.dusk != null || trip.period === 'evening' || !trip.wait || trip.aside ||
        trip.path[trip.next - 1]?.chair || trip.climbing !== undefined || trip.stairs !== undefined ||
        (trip.inside && trip.inside !== mill.lot)) return false
    const from = { x: a.x, y: a.y, z: a.z, lot: trip.inside, level: trip.level }
    const spot = localPoint(mill.lot, 0, { x: apronX, y: safetyLine })
    const path = walkBetween([from, pause(spot, 'Signalling the crane', Infinity, -Math.PI / 2, 'look')])
    takeWalk(a, path, 'mill')
  }
  const work = a.trip!
  if (work.next < work.path.length || !work.wait) {
    follow(f, a, work, dt)
    // If the trolley has already moved, let Leon take his first step
    // along the apron from the exact point where his walk ended.
    if (crane && work.next === work.path.length) crane.helperX = a.x - mill.x
  } else if (crane?.operating) {
    a.x = mill.x + crane.helperX
    a.y = mill.y + crane.helperY
    a.yaw = crane.helperYaw
    a.vx = a.vy = a.speed = 0
  } else if (a.speed || a.feet.some(foot => Math.hypot(foot.x - a.x, foot.y - a.y) > .42)) stand(a)
  return true
}

export function updateStaff(f: Flight, dt: number) {
  const period = dailyPeriod(f.day)
  const turn = f.day?.shift?.firstWeek?.turn
  const listener = turn?.scene === 'atBakery' ? undefined : turn?.near
  const checkFuel = !f.region && Math.floor(f.time) !== Math.floor(f.time - dt)
  if(f.dog)updateDog(f,f.dog,dt,period!=='morning')
  for (const a of f.staff) {
    // A patient can answer on the way to the cot. Sal must still be
    // able to finish the admission while the pilot listens.
    if (f.conversation?.id === a.profile.id || (listener === a.profile.id && !a.injury && a.trip)) {
      a.attention = Math.min(1, a.attention + dt * 3.6)
      if (a.trip?.motion === 'cot') continue
      // Only this person's errand waits. Turn on the planted feet and
      // let a step in progress settle before gesturing with a free hand.
      const speed = a.speed, yaw = a.yaw
      const aim = Math.atan2(f.pilot.y-a.y,f.pilot.x-a.x) - yaw
      const turn = Math.atan2(Math.sin(aim), Math.cos(aim))
      if(a.trip?.wait && (a.trip.path[a.trip.next-1].chair || a.trip.path[a.trip.next-1].nozzle || a.trip.motion==='camp' || a.trip.motion==='kneel' || a.trip.motion==='paw')){
        if(a.trip.motion==='paw')callStanley(f,a.trip,a.trip.path[a.trip.next-1])
        a.trip.gaze=turn
        continue
      }
      a.vx = a.vy = a.speed = 0
      a.yaw += Math.max(-dt*5.6, Math.min(dt*5.6, turn))
      balance(a,speed,yaw,turn,dt)
      stride(a,dt)
    } else {
      if (a.profile.id === 'leon' && millShift(f, a, dt)) continue
      if (a.profile.id === 'eddie' && a.trip?.motion === 'signal' && (!f.cargo?.line || f.cargo.lifted)) {
        a.trip.motion = 'list'
        a.trip.action = 'Checking the lift plan'
      }
      if(a.trip?.recall)reportForDuty(a,a.trip.recall)
      else if (f.day && (a.trip?.period && a.trip.period !== period || a.trip?.motion === 'cot' ||
          (a.profile.id === 'june' && f.day.shift?.bread && a.trip?.wait) ||
          (a.profile.id === 'kit' && a.trip?.period === 'evening' && a.trip.wait))) continueDay(f,a,period)
      if (a.trip?.beforeRide && f.day) leaveForPickup(f.day, a, a.trip)
      if (checkFuel && a.trip) fuelErrand(f, a, a.trip)
      if (a.trip) follow(f,a,a.trip,dt)
      if (a.attention) a.attention = Math.max(0, a.attention - dt * 1.45)
      else if(a.trip?.gaze!==undefined)a.trip.gaze=undefined
    }
  }
  examinePatient(f)
}
