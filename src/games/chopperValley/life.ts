import { signalLamps } from './freightYard.ts'
import { lenses, travelling } from './lights.ts'
import { signalY, tunnel } from './blackwood.ts'
import { roadFrame } from './roadFrame.ts'
import { inFrame, localScale } from './visibility.ts'
import { tailgateOpen } from './supplies.ts'
import { cabDoor, cabVisit } from './pickup.ts'
import { cabClock } from './serviceRoad.ts'
import { pickupCab, drawDriver, drawTruckGuest } from './truckCab.ts'
import { dogOnSeat } from './dogs.ts'
import { riding } from './dogRide.ts'
import { trafficWait, visit } from './boarding.ts'
import { drawDoors, drawVisit, fitDoors, mobileDoors, type DoorModel } from './doors.ts'
import { form } from './forms.ts'
import type { LiveMesh, Mesh } from './geometry.ts'
import type { Flight, Point } from './flight.ts'
import type { View } from './view.ts'
import { utilityPaint, wagonPaint, distantPaint, drawGear, runningGear, timber, utility, vehicle } from './vehicles.ts'
import { cattleModels, drawCattle } from './cattle.ts'
import { bays } from './motorPool.ts'

export function fleetModels(MeshType: new () => Mesh) {
  // Only cut the doors on the shell used during a visit. The traveller
  // replaces the baked driver until reboarding. Bus passengers use the
  // folding door while the driver stays at the wheel.
  const road = (length: number, color: number, cargo?: 'logs' | 'freight') => {
    const bake = (
      body: Mesh,
      gear: ReturnType<typeof runningGear>,
    ): ReturnType<typeof vehicle> | 'timber' => {
      if (!cargo) return vehicle(body, length, color, gear)
      timber(body, gear, cargo === 'freight')
      return 'timber' as const
    }
    const gear = runningGear(MeshType)
    const closed = new MeshType(),
      distant = new MeshType(),
      stopped = new MeshType()
    const kind = bake(closed, gear)
    bake(distant, runningGear(MeshType, 'far'))
    if (kind === 'bus') stopped.data = closed.data
    else bake(stopped, runningGear(MeshType, 'empty'))
    const access = mobileDoors(MeshType, stopped, kind, length)
    // Bus passengers board on the right. Other traffic uses the
    // forward left cab door, independent of rear doors and shutters.
    const door = kind === 'bus'
      ? 0
      : access.leaves.findIndex((leaf) => leaf.face === 'left' && leaf.end > 0 && leaf.motion === 'hinge')
    return { ...access, door, stopped: access.closed, closed, gear, distant, color }
  }
  // Bake the stationary shells into their terrain cells. Only the leaves
  // use the actor stream, with the same placement as the fixed body.
  const parked: { x: number; y: number; training?:boolean; paint?: number; model: DoorModel; place: (p: Point) => Point }[] = []
  for (const bay of bays) {
    const {x,y,c,color,tray,length,training}=bay
    const body = new MeshType()
    if(tray) utility(body,bay)
    const kind = tray ? tray==='medical'?'clinic':'utility' : vehicle(body,length,color)
    const floor = tray ? .01 : .007
    parked.push({
      x,y,training,paint:color,
      model:fitDoors(MeshType,body,kind,length),
      place:([a,b,h])=>[x+c*a,y+c*b,h+floor],
    })
  }
  const pickupBody = new MeshType(),
    pickupGear = runningGear(MeshType)
  utility(pickupBody, 'player', pickupGear)
  const hollow = new MeshType()
  utility(hollow, 'player', runningGear(MeshType), true)
  const farPickup = new MeshType()
  utility(farPickup, 'player', runningGear(MeshType, 'far'))
  let service:DoorModel|undefined
  const models = {
    // Open a seat well only when the named driver uses the truck.
    // It shares wheels, the interior and the steering rig with the pickup.
    hydro(){
      if(!service){
        const cab=new MeshType()
        utility(cab,bays.find(b=>b.id==='hydro')!,runningGear(MeshType),true)
        service=fitDoors(MeshType,cab,'driver')
      }
      return service
    },
    pickup: {
      ...fitDoors(MeshType, hollow, 'driver'),
      ...pickupCab(MeshType),
      closed: pickupBody,
      distant: farPickup,
      gear: pickupGear,
    },
    parked,
    cows: cattleModels(MeshType),
    bus: road(9, 0xe59a22),
    ambulance: road(5.8, 0x268476),
    car: road(4, wagonPaint),
    sedan: road(4, 0x458499),
    wagons: [road(4, 0x557f75), road(4, 0xf0d49d)],
    saloons: [road(4, 0xc48b38), road(4, 0x3c6865)],
    timber: road(7, 0xc74421, 'logs'),
    freight: road(7, 0x206454, 'freight'),
    gull: new MeshType(),
    hawk: new MeshType(),
  }
  for (const bird of [models.gull, models.hawk]) {
    const hawk = bird === models.hawk
    const color = hawk ? 0x6b4227 : 0xfffce9
    form(
      bird,
      [
        [-0.292, 0, 0.018, 0.035, 0.039],
        [-0.056, 0, 0, 0.091, 0.097],
        [0.127, 0, 0.005, 0.087, 0.092],
        [0.236, 0, 0.068, 0.065, 0.067],
        [0.312, 0, 0.069, 0.041, 0.043],
        [0.41, 0, 0.044, 0.006, 0.007],
      ],
      [color, color, color, hawk ? 0xc7975b : color, 0xff9d14],
      5,
      true,
    )
    bird.quad(
      [-0.151, -0.046, 0.02],
      [-0.151, 0.046, 0.02],
      [-0.417, 0.138, 0.056],
      [-0.417, -0.138, 0.056],
      color,
    )
  }
  return models
}
// White river birds bank over feeding stretches, flapping in short bursts
// separated by glides. The group climbs and spreads ahead of a low pass.
function flock(
  m: Mesh,
  models: ReturnType<typeof fleetModels>,
  view: View,
  group: Flight['wildlife']['flocks'][number],
) {
  m.material = 0
  const { hawk, birds } = group
  for (const bird of birds) {
    const { x: u, y: v, z: height, yaw, bank, pitch, beat, phase } = bird
    const density = m.pixelsPerMetre * localScale(view, u, v, height)
    const scale = Math.max(hawk ? 1.43 : 0.92, 1.94 / density)
    if (!inFrame(view, u, v, height, 2 + scale)) continue
    const a = Math.cos(yaw),
      b = Math.sin(yaw)
    const roll = Math.sin(bank),
      level = Math.cos(bank),
      climb = Math.sin(pitch),
      flat = Math.cos(pitch)
    m.transform = ([l, r, h]) => {
      const side = r * level - h * roll,
        up = h * level + r * roll
      const forward = l * flat - up * climb
      return [
        u + (forward * a - side * b) * scale,
        v + (forward * b + side * a) * scale,
        height + (l * climb + up * flat) * scale,
      ]
    }
    // A thick breast joins the two wings even on an edge-on bank.
    if (density < 4) m.box(-0.305, -0.146, -0.113, 0.61, 0.292, 0.244, hawk ? 0x6b4227 : 0xfffce9)
    else m.stamp(hawk ? models.hawk : models.gull)
    const effort = Math.max(bird.effort, Math.cos(phase * 3) * (hawk ? 0.46 : 1))
    // The wrist leads the primaries on the upstroke. Shorten the projected
    // span as each bone rises so the wings fold rather than stretch.
    const arm = 0.218 + Math.sin(beat) * 0.64 * effort
    const hand = (hawk ? 0.04 : -0.15) + Math.sin(beat - 0.75) * 0.894 * effort
    const elbow = 0.421 * Math.cos(arm),
      rise = 0.421 * Math.sin(arm)
    const reach = 0.463 * Math.cos(hand),
      drop = 0.463 * Math.sin(hand)
    const color = hawk ? 0x774728 : 0xfff9ea
    const tips = hawk ? 0x372923 : 0x48535b
    for (const side of [-1, 1]) {
      const p = (x: number, t: number): Point => [x, side * (elbow + reach * t), rise + drop * t + x * 0.14]
      const wrist = p(0.165, 0),
        aft = p(hawk ? -0.22 : -0.119, 0)
      const outer = p(hawk ? 0.121 : 0.039, 0.59),
        inner = p(-0.174, 0.59)
      m.quad([0.121, side * 0.036, 0.028], wrist, aft, [-0.201, side * 0.036, 0], color)
      m.quad(wrist, outer, inner, aft, hawk ? 0x563222 : 0xe6e9df)
      m.quad(outer, p(hawk ? 0.072 : -0.146, 1), p(hawk ? -0.199 : -0.217, 0.92), inner, tips)
    }
  }
}
export function movement(m: LiveMesh, f: Flight, v: View, models: ReturnType<typeof fleetModels>) {
  const density = m.pixelsPerMetre
  const d = f.truck
  if (inFrame(v, d.x, d.y, d.z, 6)) {
    m.truckStart = m.length
    let shell = m.length
    const truck = models.pickup
    const user = cabVisit(f)
    m.transform = roadFrame(d).place
    m.pixelsPerMetre = density * localScale(v, d.x, d.y, d.z)
    distantPaint(m, utilityPaint('player'))
    drawGear(m, truck.gear, d, v.zoom)
    const gate = tailgateOpen(f.kit)
    const driving = f.pilot.mode === 'driving'
    const guest = f.rider?.truck && (f.rider.mode === 'riding' || f.rider.mode === 'boarding' || f.rider.mode === 'leaving')
      ? f.rider : undefined
    const dogRide = f.pepper?.ride?.kind === 'truck' ? f.pepper.ride : undefined
    const dog = riding(f.pepper, 'truck')
    if (gate || user || driving || guest || dog || (Math.hypot(d.x - f.pilot.x, d.y - f.pilot.y) < 28 && f.pilot.focus)) {
      m.stamp(truck.interior)
      if (!driving) m.part(shell, d, m.length)
      if (user) m.pilotStart = m.bodyStart = m.length
      if (user || driving) drawDriver(m, truck, d, user, undefined, dogRide)
      if (user) m.pilotEnd = m.length
      shell = m.length
      const passengerDoor = guest ? drawTruckGuest(m, guest, dogRide) : 0
      if(dog)dogOnSeat(m,f,dog)
      if ((guest && guest.mode !== 'riding') || (dog && dog.stage !== 'riding')) shell = m.length
      m.stamp(truck.body)
      const open = user?.open ?? 0
      drawDoors(m, truck, [
        Math.max(passengerDoor, d.side > 0 ? open : 0, dogRide?.side === 1 ? dogRide.door : 0),
        Math.max(d.side < 0 ? open : 0, dogRide?.side === -1 ? dogRide.door : 0),
        gate,
      ])
    } else m.stamp(v.zoom < 16 ? truck.distant : truck.closed)
    if (d.headlights) lenses(m, d)
    m.truckEnd = m.length
    if (!driving) m.part(shell, d, m.length)
  }
  for (let i = 0; i < models.parked.length; i++) {
    if (models.parked[i].training && !f.training) continue
    const { x, y, model, place, paint } = models.parked[i]
    const car = f.parking.mask & (1 << i) ? f.parking.cars[i] : undefined
    if (!inFrame(v, car?.x ?? x, car?.y ?? y, car?.z ?? 0, 8)) continue
    const start = m.length
    m.transform = car ? roadFrame(car).place : place
    m.pixelsPerMetre = density * localScale(v, car?.x ?? x, car?.y ?? y, car?.z ?? 0)
    if (paint !== undefined) distantPaint(m, paint)
    const driver=car && f.staff.find(a=>a.trip?.driving?.id===car.id)
    if(car && driver){
      const d=driver.trip!.driving!,cab=models.hydro()
      const time=cabClock(d),entering=d.phase==='enter'
      const visit=d.phase==='road'?undefined:{time,entering,open:cabDoor(time,-1,entering)}
      drawGear(m,models.pickup.gear,{...car,...d,lift:0,frontLeft:d.distance+.8*d.turn,frontRight:d.distance-.8*d.turn},v.zoom)
      m.stamp(models.pickup.interior)
      drawDriver(m,models.pickup,{...car,steer:d.steer,side:-1,reverseLook:0,stance:null},visit,driver)
      m.stamp(cab.body)
      drawDoors(m,cab,visit?.open??0,1)
      if(f.day?.dusk!=null && d.phase==='road')lenses(m,car,d.braking)
    }else{
      if(car)m.stamp(model.body)
      drawDoors(m, model, 0)
    }
    m.part(start, bays[i], m.length)
  }
  if (!f.region && inFrame(v, tunnel.x, signalY, 3, 7)) signalLamps(m, f)
  for (let i = 0; i < f.traffic.length; i++) {
    const car = f.traffic[i]
    const { x, y, z, kind } = car
    if (y > tunnel.end + car.length / 2 || !inFrame(v, x, y, z, 10)) continue
    const scale = localScale(v, x, y, z)
    m.pixelsPerMetre = density * scale
    m.transform = roadFrame(car).place
    const variant = (i + Math.floor(i / 4)) % 3
    const model = car.freight
      ? models.freight
      : variant && kind === 'car'
        ? models.wagons[variant - 1]
        : variant && kind === 'sedan'
          ? models.saloons[variant - 1]
          : models[kind]
    const start = m.length
    distantPaint(m, model.color)
    drawGear(m, model.gear, car, v.zoom * scale, f.time)
    const person = visit(car.waiting - trafficWait)
    const index = model.door
    if (!person?.open)
      m.stamp(v.zoom * scale < 16 ? model.distant : person?.progress ? model.stopped : model.closed)
    else {
      m.stamp(model.body)
      drawDoors(m, model, person.open, index)
    }
    if (travelling(car)) lenses(m, car)
    if (kind === 'ambulance') {
      const flash = Math.sin(f.time * 13) > 0
      m.box(1.4, -0.63, 2.6, 0.28, 0.42, 0.05, flash ? 0xc4faff : 0x286fc3)
      m.box(1.4, 0.21, 2.6, 0.28, 0.42, 0.05, flash ? 0xba3317 : 0xffebd2)
    }
    m.part(start, car, m.length)
    if (person) drawVisit(m, f, model, index, person, 32 + i)
  }
  m.pixelsPerMetre = density
  drawCattle(m, f, v, models.cows)
  for (const group of f.wildlife.flocks) flock(m, models, v, group)
}
