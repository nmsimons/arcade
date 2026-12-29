import { roofLoad } from './turnoffModel.ts'
import { deliveryLoad } from './vehicleGoods.ts'
import { signalLamps } from './freightYard.ts'
import { island } from './fillingStation.ts'
import { pumpHoses } from './fillingStationModel.ts'
import { lenses, travelling } from './lights.ts'
import { signalY, tunnel } from './blackwood.ts'
import { pilotId } from './pilot.ts'
import { roadFrame } from './roadFrame.ts'
import { inFrame, localScale } from './visibility.ts'
import { cargoOpening } from './supplies.ts'
import { cabDoor, cabVisit } from './pickup.ts'
import { cabClock, carVisit } from './serviceRoad.ts'
import { expedition, luggage } from './suv.ts'
import { pickupCab, drawDriver, drawTruckGuest } from './truckCab.ts'
import { dogOnSeat } from './dogs.ts'
import { riding } from './dogRide.ts'
import { trafficWait, visit, type Visit } from './boarding.ts'
import { drawDoors, drawVisit, fitDoors, mobileDoors, seatedDriver, takeGlass } from './doors.ts'
import { form } from './forms.ts'
import { restored } from './livery.ts'
import { fadedTruck } from './weathering.ts'
import type { LiveMesh, Mesh } from './geometry.ts'
import type { Flight, Point } from './flight.ts'
import type { View } from './view.ts'
import { utilityPaint, wagonPaint, distantPaint, drawGear, runningGear, timber, utility, vehicle } from './vehicles.ts'
import { cattleModels, drawCattle } from './cattle.ts'
import { bays } from './motorPool.ts'

export function fleetModels(MeshType: new () => Mesh) {
  // Keep the uncut road body for cruising and separate the doors
  // once for boarding. A driver uses one seat in both versions.
  const road = (length: number, color: number, cargo?: 'logs' | 'freight', id?: typeof bays[number]['id']) => {
    const bake = (
      body: Mesh,
      gear: ReturnType<typeof runningGear>,
    ): ReturnType<typeof vehicle> | 'timber' | 'freight' => {
      if (!cargo) return vehicle(body, length, color, gear, id)
      timber(body, gear, cargo === 'freight')
      return cargo === 'freight' ? 'freight' : 'timber'
    }
    const gear = runningGear(MeshType)
    const shell = new MeshType(), distant = new MeshType()
    const kind = bake(shell, gear)
    bake(distant, runningGear(MeshType, 'far'))
    const access = mobileDoors(MeshType, shell, kind, length)
    const seats = new Map<number, Mesh>()
    // Bus passengers board on the right. Other traffic uses the
    // forward left cab door, independent of rear doors and shutters.
    const door = kind === 'bus'
      ? 0
      : access.leaves.findIndex((leaf) => leaf.face === 'left' && leaf.end > 0 && leaf.motion === 'hinge')
    return {
      ...access, door, gear, distant, color,
      driver(id: number, resident?: Flight['staff'][number]) {
        let actor = seats.get(id)
        if (!actor) seats.set(id, actor = seatedDriver(MeshType, gear.seat!, id, resident))
        return actor
      },
    }
  }
  // Bake both complete poses into the yard's coordinates. A parked
  // vehicle then needs one typed-array copy and no transform per frame.
  const bench = pickupCab(MeshType).interior
  const parked = bays.map((bay) => {
    const { x, y, c, color, tray, length } = bay
    const build = (m: Mesh, gear?: ReturnType<typeof runningGear>) => {
      if (!tray) return vehicle(m, length, color, gear, bay.id)
      utility(m, bay, gear)
      return tray === 'medical' ? 'clinic' : 'utility'
    }
    const shell = new MeshType()
    build(shell)
    const glass = takeGlass(MeshType, shell)
    if (tray) shell.stamp(bench)
    const floor = tray ? .01 : .007
    const place = ([a, b, h]: Point): Point => [x + c * a, y + c * b, h + floor]
    const bake = (...meshes: Mesh[]) => {
      const world = new Float32Array(meshes.reduce((n, mesh) => n + mesh.data.length, 0))
      let j = 0
      for (const { data } of meshes) {
        for (let i = 0; i < data.length; i += 5) {
          world[j++] = x + c * data[i]
          world[j++] = y + c * data[i + 1]
          world[j++] = floor + data[i + 2]
          world[j++] = data[i + 3]
          world[j++] = data[i + 4]
        }
      }
      return world
    }
    const distant = new MeshType()
    build(distant, runningGear(MeshType, 'parked'))
    const small = bake(distant), full = bake(shell, glass)
    // No need to clip every triangle in a closed vehicle or keep two
    // copies of all the moving parts until someone actually uses it.
    let hinged: ReturnType<typeof fitDoors> | undefined
    let mobile: ReturnType<typeof road> | undefined
    return {
      x, y, c, floor, paint: color, small, full,
      get mobile() { return mobile ??= road(length, color, undefined, bay.id) },
      get model() {
        if (!hinged) {
          const body = new MeshType()
          hinged = fitDoors(MeshType, body, build(body), length)
        }
        return hinged
      },
      place,
    }
  })
  const pickup = { ...expedition(MeshType), ...pickupCab(MeshType, true) }
  let tired: typeof pickup | undefined
  let packed: Mesh | undefined
  let service: (ReturnType<typeof fitDoors> & ReturnType<typeof pickupCab> & { gear: ReturnType<typeof runningGear> }) | undefined
  // A valley with no scheduled road traffic should pay nothing for
  // clipping a coach or a lorry into doors, windows and moving gear.
  type Mobile = ReturnType<typeof road>
  const traffic: Partial<Record<'bus' | 'ambulance' | 'car' | 'sedan' | 'timber' | 'freight', Mobile>> = {}
  let wagons: Mobile[] | undefined, saloons: Mobile[] | undefined
  const models = {
    // Open a seat well only when the named driver uses the truck.
    // The Hydro pickup keeps its shorter tyres and its original axle positions.
    hydro() {
      if (!service) {
        const cab = new MeshType(), gear = runningGear(MeshType)
        utility(cab, bays.find(b => b.id === 'hydro')!, gear)
        service = { ...fitDoors(MeshType, cab, 'driver'), ...pickupCab(MeshType), gear }
      }
      return service
    },
    pickup,
    get tired() { return tired ??= { ...pickup, ...expedition(MeshType, true) } },
    get luggage() { return packed ??= luggage(new MeshType()) },
    parked,
    cows: cattleModels(MeshType),
    get bus() { return traffic.bus ??= road(9, 0xe59a22) },
    get ambulance() { return traffic.ambulance ??= road(5.8, 0x268476) },
    get car() { return traffic.car ??= road(4, wagonPaint) },
    get sedan() { return traffic.sedan ??= road(4, 0x458499) },
    get wagons() { return wagons ??= [road(4, 0x557f75), road(4, 0xf0d49d)] },
    get saloons() { return saloons ??= [road(4, 0xc48b38), road(4, 0x3c6865)] },
    get timber() { return traffic.timber ??= road(7, 0xc74421, 'logs') },
    get freight() { return traffic.freight ??= road(7, 0x206454, 'freight') },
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
    const scale = Math.max(group.kestrels ? .62 : hawk ? 1.43 : .92, 1.94 / density)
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
    const color = group.kestrels ? 0xb15a28 : hawk ? 0x774728 : 0xfff9ea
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

// Change the shell only once a car is about three art pixels wide.
const vehicleDetail = 1.6

function roadBody(m: LiveMesh, f: Flight, model: ReturnType<typeof fleetModels>['car'], person: Visit | undefined,
    id: number, bus = false, resident?: Flight['staff'][number]) {
  const index = model.door
  const far = m.pixelsPerMetre < vehicleDetail && !person?.open
  // The coach keeps its own driver while a passenger uses the door.
  if (!far && (bus || !person?.progress)) m.stamp(model.driver(bus ? id + f.traffic.length : id, resident))
  if (person?.open && person.progress && !person.gait)
    drawVisit(m, f, model, index, person, id, 0, bus ? undefined : model.gear.seat, resident)
  if (far) m.stamp(model.distant)
  else if (!person?.open) m.stamp(model.closed)
  else {
    m.stamp(model.body)
    drawDoors(m, model, person.open, index)
    m.stamp(model.glazing.body)
    drawDoors(m, model.glazing, person.open, index)
  }
}

export function movement(m: LiveMesh, f: Flight, v: View, models: ReturnType<typeof fleetModels>, night = false) {
  const density = m.pixelsPerMetre
  const d = f.truck
  if (inFrame(v, d.x, d.y, d.z, 6)) {
    m.truckStart = m.length
    let shell = m.length
    const fresh = restored(f.day, 'truck')
    const truck = fresh ? models.pickup : models.tired
    const user = cabVisit(f)
    m.transform = roadFrame(d).place
    m.pixelsPerMetre = density * localScale(v, d.x, d.y, d.z)
    distantPaint(m, fresh ? utilityPaint('player') : fadedTruck)
    drawGear(m, truck.gear, d, m.pixelsPerMetre)
    const gate = cargoOpening(f)
    const driving = f.pilot.mode === 'driving'
    const guests = f.riders.some(r => r.truck && (r.mode === 'riding' || r.mode === 'boarding' || r.mode === 'leaving'))
    const dogRide = f.pepper?.ride?.kind === 'truck' ? f.pepper.ride : undefined
    const dog = riding(f.pepper, 'truck')
    if (gate || user || driving || guests || dog || (Math.hypot(d.x - f.pilot.x, d.y - f.pilot.y) < 28 && f.pilot.focus)) {
      m.stamp(truck.interior)
      if (!driving) m.part(shell, d, m.length)
      if (user) m.pilotStart = m.bodyStart = m.length
      if (user || driving) drawDriver(m, truck, d, user, undefined, dogRide)
      if (user) m.pilotEnd = m.length
      shell = m.length
      const open = user?.open ?? 0
      const doors = [
        Math.max(d.side > 0 ? open : 0, dogRide?.side === 1 ? dogRide.door : 0),
        Math.max(d.side < 0 ? open : 0, dogRide?.side === -1 ? dogRide.door : 0),
        0, 0, gate, gate,
      ]
      for (const r of f.riders) {
        if (!r.truck || (r.mode !== 'riding' && r.mode !== 'boarding' && r.mode !== 'leaving')) continue
        const i = r.front ? 0 : r.side > 0 ? 2 : 3
        doors[i] = Math.max(doors[i], drawTruckGuest(m, truck, d, r, dogRide))
        if (r.mode !== 'riding') shell = m.length
      }
      if (dog) dogOnSeat(m, f, dog)
      if (dog && dog.stage !== 'riding') shell = m.length
      if (doors.some(Boolean)) {
        m.stamp(truck.body)
        drawDoors(m, truck, doors)
        m.stamp(truck.glazing.body)
        drawDoors(m, truck.glazing, doors)
      } else m.stamp(truck.closed)
    } else if (m.pixelsPerMetre < vehicleDetail) m.stamp(truck.distant)
    else {
      m.stamp(truck.interior)
      m.stamp(truck.closed)
    }
    if (f.day?.arrival || (driving && f.day?.shift?.winter?.choice === 'north')) m.stamp(models.luggage)
    else if (f.day?.shift?.cabin?.roof === 'loaded') roofLoad(m)
    else deliveryLoad(m, f)
    if (d.headlights) lenses(m, d)
    m.truckEnd = m.length
    if (!driving) m.part(shell, d, m.length)
  }
  for (const site of f.parking.cars) {
    const i = site.index
    const { x, y, c, floor, place, paint, small, full } = models.parked[i]
    const car = f.parking.mask & (1 << i) ? site : undefined
    if (!inFrame(v, car?.x ?? x, car?.y ?? y, car?.z ?? 0, 8)) continue
    const start = m.length
    m.transform = car ? roadFrame(car).place : place
    m.pixelsPerMetre = density * localScale(v, car?.x ?? x, car?.y ?? y, car?.z ?? 0)
    if (paint !== undefined) distantPaint(m, paint)
    const driver = car && f.staff.find(a => a.trip?.driving?.id === car.id)
    if (car && driver && !car.tray) {
      const d = driver.trip!.driving!, model = models.parked[i].mobile
      drawGear(m, model.gear, {
        ...car, ...d, lift: 0, frontLeft: d.distance + .76 * d.turn, frontRight: d.distance - .76 * d.turn,
      }, m.pixelsPerMetre, f.time)
      roadBody(m, f, model, carVisit(d), driver.index, false, driver)
      if ((night || f.day?.dusk != null) && d.phase === 'road') lenses(m, car, d.braking)
    } else if (car && driver) {
      const d = driver.trip!.driving!, cab = models.hydro()
      const time = cabClock(d), entering = d.phase === 'enter'
      const visit = d.phase === 'road' ? undefined : { time, entering, open: cabDoor(time, -1, entering) }
      drawGear(m, cab.gear, {
        ...car, ...d, lift: 0, frontLeft: d.distance + .8 * d.turn, frontRight: d.distance - .8 * d.turn,
      }, m.pixelsPerMetre)
      m.stamp(cab.interior)
      drawDriver(m, cab, { ...car, steer: d.steer, side: -1, reverseLook: 0, stance: null }, visit, driver)
      m.stamp(cab.body)
      drawDoors(m, cab, visit?.open ?? 0, 1)
      m.stamp(cab.glazing.body)
      drawDoors(m, cab.glazing, visit?.open ?? 0, 1)
      if (f.day?.dusk != null && d.phase === 'road') lenses(m, car, d.braking)
    } else {
      const vertices = m.pixelsPerMetre >= vehicleDetail ? full : small
      if (!car) m.appendWorld(vertices)
      else {
        // Rebase the same baked batch after an impact. Convert out of
        // the original parking space once per transform, including glass.
        const moved = m.transform
        m.transform = ([u, v, h]) => moved([c * (u - x), c * (v - y), h - floor])
        m.stampVertices(vertices)
        m.transform = moved
      }
    }
    m.part(start, bays[i], m.length, site)
  }
  if (!f.region && inFrame(v, tunnel.x, signalY, 3, 7)) signalLamps(m, f)
  if (!f.region && inFrame(v, island.x, island.y, 1, 6)) {
    m.pixelsPerMetre = density * localScale(v, island.x, island.y, 1)
    if (m.pixelsPerMetre > 2) pumpHoses(m, f)
  }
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
    drawGear(m, model.gear, car, m.pixelsPerMetre, f.time)
    const person = visit(car.waiting - trafficWait)
    const bus = kind === 'bus'
    // Reserve the pilot's flight suit. A visitor gets the same face at
    // the wheel, in the doorway and on foot, even on a busy route.
    const visitor = pilotId + 1 + i
    roadBody(m, f, model, person, visitor, bus)
    if (travelling(car)) lenses(m, car)
    if (kind === 'ambulance') {
      const flash = Math.sin(f.time * 13) > 0
      m.box(1.252, -.684, 2.603, .296, .408, .041, flash ? 0xc4faff : 0x286fc3)
      m.box(1.252, .276, 2.603, .296, .408, .041, flash ? 0xba3317 : 0xffebd2)
    }
    m.part(start, car, m.length, car)
    if (person?.gait) drawVisit(m, f, model, model.door, person, visitor)
  }
  m.pixelsPerMetre = density
  drawCattle(m, f, v, models.cows)
  if (!night) for (const group of f.wildlife.flocks) flock(m, models, v, group)
}
