import { local, worldPoint } from './buildings/axes.ts'
import { zebra, usingZebra } from './townPaving.ts'
import type { Flight } from './flight.ts'
import { footwork, stand, balance, stride } from './footwork.ts'
import { moorings } from './lake.ts'
import { skiff } from './valley.ts'
import { people, routine } from './residents.ts'
import { walkAt } from './buildings/walking.ts'
import { begin, locate, journeyFloor, journeyTread, type Journey } from './errands.ts'

export type { Outfit } from './residents.ts'

// Check both directions at the kerb. A driver already inside braking
// distance goes through before the pedestrian claims the crossing.
function canCross(f: Flight) {
  for (const car of f.traffic) {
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
export function createStaff() {
  return people.map((profile,index) => {
    const trip=begin(routine(profile))
    const {x,y,z,face} = trip.path[0]
    const person = {
      ...footwork(), index, profile, trip: trip as Journey | undefined,
      outfit:profile.outfit, jacket:profile.jacket, x,y,z, yaw:face ?? 0,
      crossing:false, along:y-zebra.y, waiting:0,
      floor:(u:number,v:number)=>journeyFloor(trip,u,v),
    }
    locate(trip,x,y)
    person.tread = (u,v)=>journeyTread(trip,u,v)
    stand(person)
    return person
  })
}

export function staffAt(
  f: Flight,
  x: number,
  y: number,
  z: number,
  radius: number,
  ignore?: Flight['staff'][number],
) {
  return f.staff.some(
    (a) => a !== ignore && Math.abs(a.z - z) < 1.65 && (a.x - x) ** 2 + (a.y - y) ** 2 < radius ** 2,
  )
}

// Each vehicle follows its named driver or crew, even if a bump has
// pushed it out of its original space. The pilot has the red pickup.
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
  const keeper=name && keepers.get(name.id)
  if(name && keeper) return name.name+' · '+keeper
}

// Discovery belongs in the existing on-foot hint, never a floating name tag.
export function neighbour(f: Flight) {
  const p = f.pilot
  if (p.mode !== 'walking' || p.travel.mode !== 'ground' || p.speed > 2.7) return
  let best = 2.62 ** 2
  let closest
  for (const person of f.staff) {
    if (Math.abs(person.z-p.z) > 0.74) continue
    const dist = (p.x-person.x)**2+(p.y-person.y)**2
    if (dist > best) continue
    const lot = person.trip?.inside
    if (lot !== f.rooms?.cut?.lot) continue
    if (lot) {
      if (!walkAt(lot)(f.rooms!.level).across(
        local(lot,p.x,p.y),
        local(lot,person.x,person.y),
      )) continue
    }
    closest = person
    best = dist
  }
  if (!closest) return parkedNear(f)
  const {profile,trip} = closest
  return profile.name + ' · ' + (trip?.wait ? trip.action : profile.job)
}

// Reserve the truck's actual travel lane. Give a passing vehicle a
// moment to clear before choosing to turn back at an obstruction.
function clear(f: Flight, a: Flight['staff'][number], x: number, y: number) {
  const z = a.z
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
  if (p.mode !== 'seated' && Math.abs(z - p.z) < 1.7) {
    // Look to the closest point on the pilot's next stride, including
    // the landing run of a jump. Leave the pilot a clear line through.
    const dx = x - p.x,
      dy = y - p.y
    const t = Math.max(0, Math.min(0.9, (dx * p.vx + dy * p.vy) / Math.max(0.01, p.speed ** 2)))
    const ahead = (dx - t * p.vx) ** 2 + (dy - t * p.vy) ** 2
    const here = (a.x - p.x - t * p.vx) ** 2 + (a.y - p.y - t * p.vy) ** 2
    if (ahead < (a.trip?.inside ? .7 : .95) ** 2 && ahead <= here) return false
  }
  const u = x - d.x,
    v = y - d.y
  if (Math.abs(z - d.z) < 1.7 && Math.abs(u * d.s - v * d.c) < 1.67) {
    const along = u * d.c + v * d.s
    if (Math.abs(along) < 2.94 || (along * d.speed > 0 && Math.abs(along) < 2.94 + Math.abs(d.speed) * 0.72))
      return false
  }
  if (f.z - z < 2.3) {
    const c = Math.cos(f.yaw),
      s = Math.sin(f.yaw),
      a = x - f.x,
      b = y - f.y
    const along = a * c + b * s
    if (along > -7.7 && along < 3.5 && Math.abs(a * s - b * c) < (along < -2.4 ? 1.2 : 2.2)) return false
  }
  return true
}

// In a doorway a courteous stop can become a deadlock. Look for a
// route around the pilot. In a one-person opening, step off the line
// of the door and let them pass before resuming the same errand.
function makeRoom(f: Flight, a: Flight['staff'][number], trip: Journey) {
  const lot=trip.inside, p=f.pilot, target=trip.path[trip.next]
  if (!lot || !target || trip.stairs!==undefined || f.rooms?.cut?.lot!==lot ||
    f.rooms.level!==trip.level || Math.hypot(a.x-p.x,a.y-p.y)>2.25) return
  const nav=walkAt(lot)(trip.level)
  const here=local(lot,a.x,a.y), there=local(lot,target.x,target.y)
  const pilot=local(lot,p.x,p.y)
  const via=nav.route(here,there,.08,pilot)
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

function follow(f: Flight, a: Flight['staff'][number], trip: Journey, dt: number) {
  const { path, next } = trip
  trip.elapsed += dt
  const from = path[next-1]
  const dest = path[next] ?? from
  if(next === path.length && !a.speed && trip.elapsed > 1.5) return
  const via=trip.passing?.[0]
  const goalPoint=via ?? dest
  const x = goalPoint.x - a.x, y = goalPoint.y - a.y
  const speed = a.speed, yaw = a.yaw
  const remaining = Math.hypot(x,y), dx = x / (remaining || 1), dy = y / (remaining || 1)
  const ahead = Math.min(remaining, 0.35 + speed * speed / 13)
  a.crossing = !!(from.crossing && dest.crossing)
  a.along = a.y - zebra.y
  const kerb = a.crossing && !usingZebra(a) && a.along * dy < 0 && Math.abs(a.along) < zebra.approach + ahead
  const resting = trip.wait > 0
  if (resting) trip.wait = Math.max(0, trip.wait - dt)
  else if ((kerb && !canCross(f)) || !clear(f,a,a.x + ahead*dx,a.y + ahead*dy)) a.waiting = 0.14
  else a.waiting = Math.max(0, a.waiting - dt)
  if (trip.inside && a.waiting && !resting) {
    trip.stalled=(trip.stalled??0)+dt
    if (trip.stalled>.38) {
      makeRoom(f,a,trip)
      trip.stalled=0
    }
  } else trip.stalled=0
  const goal = resting && from.face !== undefined ? from.face : Math.atan2(y,x)
  const turn = Math.atan2(Math.sin(goal-yaw), Math.cos(goal-yaw))
  const after = via ? trip.passing?.[1] ?? dest : path[next+1] ?? dest
  const u = after.x-goalPoint.x, v = after.y-goalPoint.y
  const bend = Math.max(0, 1-(dx*u+dy*v)/(Math.hypot(u,v)||1))
  const pace = dest.pace ?? (trip.stairs !== undefined ? 1.06 : trip.inside ? 1.3 : 1.5)
  const corner = !via && dest.wait ? 0 : pace * Math.max(0.3,1-bend*0.45)
  const target = resting || a.waiting || Math.abs(turn)>1.84 ? 0 : Math.min(pace,Math.sqrt(corner*corner+6*remaining))
  a.speed = Math.max(speed-dt*7,Math.min(speed+dt*4.2,target))
  const walk = resting ? 0 : Math.min(a.speed * dt,remaining)
  a.x += walk*dx
  a.y += walk*dy
  a.yaw += Math.min(dt*5.6,Math.max(-dt*5.6,turn))
  a.vx = dx*a.speed
  a.vy = dy*a.speed
  if (via && walk>=remaining) trip.passing?.shift()
  else if (!resting && walk >= remaining) {
    trip.next++
    trip.elapsed=0
    trip.wait=trip.duration=trip.next === path.length ? Infinity : dest.wait ?? 0
    trip.action=dest.action ?? ''
    trip.motion=dest.motion
  }
  locate(trip,a.x,a.y)
  a.z = a.floor(a.x,a.y)
  balance(a,speed,yaw,turn,dt)
  stride(a,dt)
}

export function updateStaff(f: Flight, dt: number) {
  for (const a of f.staff) {
    if(a.trip) follow(f,a,a.trip,dt)
  }
  if (f.day?.jobs.some(j=>j.rescue?.stage==='treated')) {
    const patient=f.staff.find(a=>a.profile.id==='robin')?.trip
    if (patient?.motion==='cot' && patient.elapsed>1.34) {
      const sal=f.staff.find(a=>a.profile.id==='sal')!.trip!
      if (sal.motion!=='ankle') {
        sal.action='Examining Robin’s ankle'
        sal.motion='ankle'
        sal.elapsed=0
      }
    }
  }
}
